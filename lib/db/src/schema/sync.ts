import { pgTable, serial, text, integer, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Web Push subscriptions (one row per device/browser)
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: serial("id").primaryKey(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  ua: text("ua"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const insertPushSubSchema = createInsertSchema(pushSubscriptions).omit({
  id: true,
  createdAt: true,
});
export type PushSubscription = typeof pushSubscriptions.$inferSelect;
export type InsertPushSub = z.infer<typeof insertPushSubSchema>;

// Multi-device synced context pins (small text snippets injected into chat preamble)
export const contextPins = pgTable("context_pins", {
  id: serial("id").primaryKey(),
  text: text("text").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const insertContextPinSchema = createInsertSchema(contextPins).omit({
  id: true,
  createdAt: true,
});
export type ContextPin = typeof contextPins.$inferSelect;

// Multi-device synced palette command history
export const paletteHistory = pgTable("palette_history", {
  id: serial("id").primaryKey(),
  command: text("command").notNull(),
  count: integer("count").notNull().default(1),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }).defaultNow().notNull(),
});
export type PaletteHistoryEntry = typeof paletteHistory.$inferSelect;

// Multi-device synced watchlist keywords
export const watchlistKeywords = pgTable("watchlist_keywords", {
  id: serial("id").primaryKey(),
  keyword: text("keyword").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const insertWatchKeywordSchema = createInsertSchema(watchlistKeywords).omit({
  id: true,
  createdAt: true,
});
export type WatchlistKeyword = typeof watchlistKeywords.$inferSelect;
