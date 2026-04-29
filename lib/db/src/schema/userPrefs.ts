import { pgTable, serial, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const userPrefs = pgTable("user_prefs", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const insertUserPrefSchema = createInsertSchema(userPrefs).omit({
  id: true,
  updatedAt: true,
});

export type UserPref = typeof userPrefs.$inferSelect;
export type InsertUserPref = z.infer<typeof insertUserPrefSchema>;

export const shortcutsTable = pgTable("shortcuts", {
  id: serial("id").primaryKey(),
  trigger: text("trigger").notNull(),
  url: text("url").notNull(),
  label: text("label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const insertShortcutSchema = createInsertSchema(shortcutsTable).omit({
  id: true,
  createdAt: true,
});

export type Shortcut = typeof shortcutsTable.$inferSelect;
export type InsertShortcut = z.infer<typeof insertShortcutSchema>;

export const macrosTable = pgTable("macros", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  trigger: text("trigger").notNull(),
  urls: text("urls").array().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const insertMacroSchema = createInsertSchema(macrosTable).omit({
  id: true,
  createdAt: true,
});

export type Macro = typeof macrosTable.$inferSelect;
export type InsertMacro = z.infer<typeof insertMacroSchema>;
