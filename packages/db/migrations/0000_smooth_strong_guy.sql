CREATE TABLE `families` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`publishedVersion` text
);
--> statement-breakpoint
CREATE TABLE `conversion_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`family` text NOT NULL,
	`version` text NOT NULL,
	`sourceKey` text NOT NULL,
	`outputKey` text,
	`state` text DEFAULT 'queued' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`family`) REFERENCES `families`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `family_version` ON `conversion_jobs` (`family`,`version`);