import { doublePrecision, integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const alerts = pgTable("alerts", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  riskLevel: text("risk_level").notNull(), // MEDIUM | CRITICAL
  riskScore: doublePrecision("risk_score").notNull(),
  vehicleTrackId: integer("vehicle_track_id").notNull(),
  pedestrianTrackId: integer("pedestrian_track_id").notNull(),
  vehicleClass: text("vehicle_class").notNull().default("car"),
  ttc: doublePrecision("ttc"),
  distance: doublePrecision("distance"),
  source: text("source").notNull().default("demo"), // webcam | video | demo
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  snapshot: text("snapshot"), // JPEG data URL
});

export const appSettings = pgTable("app_settings", {
  id: integer("id").primaryKey(),
  data: jsonb("data").$type<Record<string, number | boolean>>().notNull(),
});

export const counters = pgTable("counters", {
  id: integer("id").primaryKey(),
  pedestrians: integer("pedestrians").notNull().default(0),
  vehicles: integer("vehicles").notNull().default(0),
});
