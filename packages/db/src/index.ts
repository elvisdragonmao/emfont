import { drizzle } from "drizzle-orm/d1";
import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
export const families = sqliteTable("families", { id: text().primaryKey(), name: text().notNull(), publishedVersion: text() });
export const jobs = sqliteTable(
	"conversion_jobs",
	{
		id: text().primaryKey(),
		family: text()
			.notNull()
			.references(() => families.id),
		version: text().notNull(),
		sourceKey: text().notNull(),
		outputKey: text(),
		state: text({ enum: ["queued", "working", "failed", "ready"] })
			.notNull()
			.default("queued"),
		attempts: integer().notNull().default(0)
	},
	t => [uniqueIndex("family_version").on(t.family, t.version)]
);
export const database = (db: D1Database) => drizzle(db, { schema: { families, jobs } });
export type ConversionRequest = Pick<typeof jobs.$inferSelect, "id" | "version" | "sourceKey" | "family">;
