import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { timestamps, uuidPk } from "../helpers";
import { participants } from "./participants";
import { secretSantaLists } from "./secret-santa-lists";

export const ASSIGNMENT_EMAIL_STATUSES = ["pending", "sent", "failed"] as const;
export type AssignmentEmailStatus = (typeof ASSIGNMENT_EMAIL_STATUSES)[number];

export const assignments = pgTable(
  "assignments",
  {
    id: uuidPk(),
    listId: text()
      .notNull()
      .references(() => secretSantaLists.id, { onDelete: "cascade" }),
    giverId: text()
      .notNull()
      .unique()
      .references(() => participants.id, { onDelete: "cascade" }),
    recipientId: text()
      .notNull()
      .unique()
      .references(() => participants.id, { onDelete: "cascade" }),
    revealTokenHash: text().notNull(),
    revealTokenEncrypted: text().notNull(),
    revealedAt: timestamp({ withTimezone: true, precision: 3 }),
    deliveryVersion: integer().notNull().default(1),
    emailStatus: text().$type<AssignmentEmailStatus>().notNull().default("pending"),
    lastEmailSentAt: timestamp({ withTimezone: true, precision: 3 }),
    lastEmailError: text(),
    ...timestamps(),
  },
  table => [
    index("assignments_list_id_idx").on(table.listId),
    uniqueIndex("assignments_reveal_token_hash_idx").on(table.revealTokenHash),
    check(
      "assignments_no_self_draw_check",
      sql`${table.giverId} <> ${table.recipientId}`,
    ),
    check(
      "assignments_email_status_check",
      sql`${table.emailStatus} IN ('pending', 'sent', 'failed')`,
    ),
    check(
      "assignments_delivery_version_check",
      sql`${table.deliveryVersion} >= 1`,
    ),
  ],
);

export type AssignmentRow = typeof assignments.$inferSelect;
export type NewAssignmentRow = typeof assignments.$inferInsert;
