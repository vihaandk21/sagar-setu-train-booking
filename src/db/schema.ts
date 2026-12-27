import { integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    pnr: text("pnr").notNull().unique(),
    train: text("train").notNull(),
    date: text("date").notNull(),
    coach: text("coach").notNull(),
    berth: integer("berth").notNull(),
    name: text("name").notNull(),
    age: integer("age").notNull(),
    gender: text("gender").notNull(),
    // only the last four digits are kept: this is a sample site
    mobileTail: text("mobile_tail").notNull(),
    fare: integer("fare").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("bookings_berth_unique").on(t.train, t.date, t.coach, t.berth)],
);
