CREATE TABLE `income_sources` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`payload` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sources_user_idx` ON `income_sources` (`user_id`);--> statement-breakpoint
ALTER TABLE `employment` ADD `source_id` integer REFERENCES income_sources(id);--> statement-breakpoint
ALTER TABLE `expenses` ADD `source_id` integer REFERENCES income_sources(id);--> statement-breakpoint
ALTER TABLE `exports` ADD `source_ids` text;--> statement-breakpoint
ALTER TABLE `income` ADD `source_id` integer REFERENCES income_sources(id);