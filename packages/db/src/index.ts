import { drizzle } from "drizzle-orm/d1";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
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
		attempts: integer().notNull().default(0),
		planHash: text(),
		weight: integer().notNull().default(400),
		createdAt: integer(),
		leaseToken: text(),
		leaseUntil: integer(),
		lastError: text()
	},
	t => [uniqueIndex("family_version").on(t.family, t.version), index("jobs_by_state").on(t.state, t.leaseUntil)]
);
export const uploadedPacks = sqliteTable(
	"uploaded_packs",
	{
		jobId: text()
			.notNull()
			.references(() => jobs.id),
		hash: text().notNull(),
		bytes: integer().notNull()
	},
	t => [primaryKey({ columns: [t.jobId, t.hash] }), index("packs_by_hash").on(t.hash)]
);
export const runnerHeartbeat = sqliteTable("runner_heartbeat", { id: integer().primaryKey(), seenAt: integer().notNull() });
export const database = (db: D1Database) => drizzle(db, { schema: { families, jobs, uploadedPacks, runnerHeartbeat } });
export type ConversionRequest = Pick<typeof jobs.$inferSelect, "id" | "version" | "sourceKey" | "family">;
