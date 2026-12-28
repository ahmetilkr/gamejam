import { numeric, timestamp, uuid } from "drizzle-orm/pg-core";

/** Bütün tablolarda ortak sütunlar ve tipler (docs/veri-modeli.md, "Ortak kurallar"). */
export const id = () => uuid("id").primaryKey().defaultRandom();
export const timestamptz = (name: string) => timestamp(name, { withTimezone: true });
export const createdAt = () => timestamptz("created_at").notNull().defaultNow();
export const money = (name: string) => numeric(name, { precision: 12, scale: 2 });
export const score = (name: string) => numeric(name, { precision: 6, scale: 2 });
