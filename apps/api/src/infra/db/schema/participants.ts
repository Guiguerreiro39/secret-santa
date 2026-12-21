import { pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

import { timestamps, uuidPk } from "../helpers";
import { secretSantaLists } from "./secret-santa-lists";

export const participants = pgTable(
  "participants",
  {
    id: uuidPk(),
    listId: text()
      .notNull()
      .references(() => secretSantaLists.id, { onDelete: "cascade" }),
    name: text().notNull(),
    email: text().notNull(),
    giftHint: text(),
    ...timestamps(),
  },
  table => [
    uniqueIndex("participants_list_id_email_idx").on(table.listId, table.email),
  ],
);

export type ParticipantRow = typeof participants.$inferSelect;
export type NewParticipantRow = typeof participants.$inferInsert;
