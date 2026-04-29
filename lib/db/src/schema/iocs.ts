import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const iocsTable = pgTable("iocs", {
  id: serial("id").primaryKey(),
  type: text("type").notNull(),
  value: text("value").notNull(),
  tags: text("tags").array().notNull().default([]),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertIocSchema = createInsertSchema(iocsTable).omit({
  id: true,
  createdAt: true,
});

export type IocEntry = typeof iocsTable.$inferSelect;
export type InsertIoc = z.infer<typeof insertIocSchema>;
