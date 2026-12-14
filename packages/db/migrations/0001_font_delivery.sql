CREATE TABLE `runner_heartbeat` (
	`id` integer PRIMARY KEY NOT NULL,
	`seenAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `uploaded_packs` (
	`jobId` text NOT NULL,
	`hash` text NOT NULL,
	`bytes` integer NOT NULL,
	PRIMARY KEY(`jobId`, `hash`),
	FOREIGN KEY (`jobId`) REFERENCES `conversion_jobs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `packs_by_hash` ON `uploaded_packs` (`hash`);--> statement-breakpoint
ALTER TABLE `conversion_jobs` ADD `planHash` text;--> statement-breakpoint
ALTER TABLE `conversion_jobs` ADD `weight` integer DEFAULT 400 NOT NULL;--> statement-breakpoint
ALTER TABLE `conversion_jobs` ADD `createdAt` integer;--> statement-breakpoint
ALTER TABLE `conversion_jobs` ADD `leaseToken` text;--> statement-breakpoint
ALTER TABLE `conversion_jobs` ADD `leaseUntil` integer;--> statement-breakpoint
ALTER TABLE `conversion_jobs` ADD `lastError` text;--> statement-breakpoint
CREATE INDEX `jobs_by_state` ON `conversion_jobs` (`state`,`leaseUntil`);