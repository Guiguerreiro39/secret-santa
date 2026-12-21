import { sql } from "drizzle-orm";
import { check, pgTable, text } from "drizzle-orm/pg-core";

import { timestamps, uuidPk } from "../helpers";

export const SECRET_SANTA_LIST_STATUSES = ["draft", "drawn"] as const;
export type SecretSantaListStatus = (typeof SECRET_SANTA_LIST_STATUSES)[number];

export const secretSantaLists = pgTable(
  "secret_santa_lists",
  {
    id: uuidPk(),
    name: text().notNull(),
    exchangeDate: text(),
    budget: text(),
    description: text(),
    passphraseHash: text().notNull(),
    passphraseSalt: text().notNull(),
    status: text().$type<SecretSantaListStatus>().notNull().default("draft"),
    ...timestamps(),
  },
  table => [
    check(
      "secret_santa_lists_status_check",
      sql`${table.status} IN ('draft', 'drawn')`,
    ),
  ],
);

export type SecretSantaListRow = typeof secretSantaLists.$inferSelect;
export type NewSecretSantaListRow = typeof secretSantaLists.$inferInsert;
