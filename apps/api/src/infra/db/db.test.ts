import { eq } from "drizzle-orm";
import { pgTable, text } from "drizzle-orm/pg-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BadRequestError, ConflictError, ValidationError } from "@/core/errors";
import { parseEnv } from "@/env";
import { createContainer } from "@/infra/container";
import { createDb } from "@/infra/db/client";
import { normalizeDbError } from "@/infra/db/errors";
import { timestamps, uuidPk } from "@/infra/db/helpers";
import { migrateDatabase } from "@/infra/db/migrate";

describe("database kernel", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs baseline PostgreSQL migrations on :memory: PGlite and probes via ping without starter tables", async () => {
    const env = parseEnv({ NODE_ENV: "test", DATABASE_URL: ":memory:" });
    const { db, client, ping, close } = createDb(env);

    await migrateDatabase(db);
    await expect(ping()).resolves.toBeUndefined();

    const starterTables = await client.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name IN ('user', 'session', 'account', 'verification', 'tasks', 'files')`,
    );
    expect(starterTables.rows).toEqual([]);

    const migrationsTable = await client.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'drizzle' AND table_name = '__drizzle_migrations'`,
    );
    expect(migrationsTable.rows.map(row => row.table_name)).toEqual(["__drizzle_migrations"]);

    const domainTables = await client.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name IN ('secret_santa_lists', 'participants', 'assignments')
       ORDER BY table_name`,
    );
    expect(domainTables.rows.map(row => row.table_name)).toEqual([
      "assignments",
      "participants",
      "secret_santa_lists",
    ]);

    const assignmentIndexes = await client.query<{ indexname: string; indexdef: string }>(
      `SELECT indexname, indexdef
       FROM pg_indexes
       WHERE schemaname = 'public' AND tablename = 'assignments'`,
    );
    expect(
      assignmentIndexes.rows.some(
        row => row.indexdef.includes("UNIQUE INDEX") && row.indexdef.includes("(reveal_token_hash)"),
      ),
    ).toBe(true);

    const participantIndexes = await client.query<{ indexname: string; indexdef: string }>(
      `SELECT indexname, indexdef
       FROM pg_indexes
       WHERE schemaname = 'public' AND tablename = 'participants'`,
    );
    expect(
      participantIndexes.rows.some(
        row => row.indexdef.includes("UNIQUE INDEX") && row.indexdef.includes("(list_id, email)"),
      ),
    ).toBe(true);

    await close();
    expect(client.closed).toBe(true);
    await expect(ping()).rejects.toThrow();
  });

  it("supports uuidPk, snake_case casing, timestamptz(3) columns, $onUpdate, transactions, and PG constraint errors", async () => {
    const sampleParents = pgTable("sample_parents", {
      id: uuidPk(),
      slug: text().notNull().unique(),
      ...timestamps(),
    });

    const sampleChildren = pgTable("sample_children", {
      id: uuidPk(),
      parentId: text()
        .notNull()
        .references(() => sampleParents.id),
      title: text().notNull(),
      ...timestamps(),
    });

    const env = parseEnv({ NODE_ENV: "test", DATABASE_URL: ":memory:" });
    const { db, client, close } = createDb(env);

    try {
      await client.query(`
        CREATE TABLE sample_parents (
          id TEXT PRIMARY KEY NOT NULL,
          slug TEXT NOT NULL UNIQUE,
          created_at TIMESTAMPTZ(3) DEFAULT NOW() NOT NULL,
          updated_at TIMESTAMPTZ(3) DEFAULT NOW() NOT NULL
        )
      `);
      await client.query(`
        CREATE TABLE sample_children (
          id TEXT PRIMARY KEY NOT NULL,
          parent_id TEXT NOT NULL REFERENCES sample_parents(id),
          title TEXT NOT NULL,
          created_at TIMESTAMPTZ(3) DEFAULT NOW() NOT NULL,
          updated_at TIMESTAMPTZ(3) DEFAULT NOW() NOT NULL
        )
      `);

      const [inserted] = await db.insert(sampleParents).values({ slug: "alpha" }).returning();
      expect(inserted.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      expect(inserted.createdAt).toBeInstanceOf(Date);
      expect(inserted.updatedAt).toBeInstanceOf(Date);

      await new Promise(resolve => setTimeout(resolve, 10));
      const [updated] = await db
        .update(sampleParents)
        .set({ slug: "alpha-2" })
        .where(eq(sampleParents.id, inserted.id))
        .returning();

      expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(inserted.updatedAt.getTime());

      let uniqueErr: unknown;
      try {
        await db.insert(sampleParents).values({ slug: "alpha-2" });
      }
      catch (err) {
        uniqueErr = err;
      }
      expect(normalizeDbError(uniqueErr)).toBeInstanceOf(ConflictError);

      let fkErr: unknown;
      try {
        await db.insert(sampleChildren).values({ parentId: "non-existent", title: "child" });
      }
      catch (err) {
        fkErr = err;
      }
      expect(normalizeDbError(fkErr)).toBeInstanceOf(BadRequestError);

      await expect(
        db.transaction(async (tx) => {
          await tx.insert(sampleParents).values({ slug: "rolled-back" });
          throw new Error("abort transaction");
        }),
      ).rejects.toThrow("abort transaction");

      const afterRollback = await db.select().from(sampleParents).where(eq(sampleParents.slug, "rolled-back"));
      expect(afterRollback).toHaveLength(0);
    }
    finally {
      await close();
    }
  });

  it("lazily initializes PGlite so constructing and closing a Container under fake timers never hangs", async () => {
    vi.useFakeTimers();

    const env = parseEnv({ NODE_ENV: "test", DATABASE_URL: ":memory:", LOG_LEVEL: "silent" });
    const container = createContainer(env);

    expect(container.client.closed).toBe(false);
    await container.close();
    expect(container.client.closed).toBe(true);
    await expect(container.checkDb()).rejects.toThrow(/closed/i);
  });

  it("marks PGlite client closed synchronously on unawaited close() so ping fails immediately", async () => {
    const env = parseEnv({ NODE_ENV: "test", DATABASE_URL: ":memory:" });
    const { client, ping } = createDb(env);

    await ping();
    const closePromise = client.close();

    expect(client.closed).toBe(true);
    await expect(ping()).rejects.toThrow(/closed/i);
    await closePromise;
  });

  it("throws a clear error when :memory: is requested and @electric-sql/pglite is unavailable", () => {
    const env = parseEnv({ NODE_ENV: "test", DATABASE_URL: ":memory:" });

    const missingModule = (code: string) => () => {
      const err = new Error(`Cannot find module '@electric-sql/pglite'`) as Error & { code: string };
      err.code = code;
      throw err;
    };

    expect(() => createDb(env, { requireModule: missingModule("MODULE_NOT_FOUND") })).toThrow(
      /@electric-sql\/pglite.*postgresql:\/\//i,
    );
    expect(() => createDb(env, { requireModule: missingModule("ERR_MODULE_NOT_FOUND") })).toThrow(
      /@electric-sql\/pglite.*postgresql:\/\//i,
    );
  });

  it("normalizes PostgreSQL constraint error codes cleanly", () => {
    expect(normalizeDbError({ code: "23505" })).toBeInstanceOf(ConflictError);
    expect(normalizeDbError({ code: "23503" })).toBeInstanceOf(BadRequestError);
    expect(normalizeDbError({ code: "23502" })).toBeInstanceOf(ValidationError);
    expect(normalizeDbError({ code: "23514" })).toBeInstanceOf(ValidationError);

    const wrappedCause = Object.assign(new Error("drizzle wrapper"), {
      cause: { code: "23505" },
    });
    expect(normalizeDbError(wrappedCause)).toBeInstanceOf(ConflictError);

    const generic = new Error("connection lost");
    expect(normalizeDbError(generic)).toBe(generic);
  });
});
