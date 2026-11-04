-- Profiles migration. The single-user tables are kept as legacy_* and their
-- rows are imported (encrypted) into the first profile created; see
-- apps/api/src/legacy-import.ts. Nothing is dropped here.
ALTER TABLE `attachments` RENAME TO `legacy_attachments`;--> statement-breakpoint
ALTER TABLE `expenses` RENAME TO `legacy_expenses`;--> statement-breakpoint
ALTER TABLE `employment` RENAME TO `legacy_employment`;--> statement-breakpoint
ALTER TABLE `income` RENAME TO `legacy_income`;--> statement-breakpoint
ALTER TABLE `year_settings` RENAME TO `legacy_year_settings`;--> statement-breakpoint
DROP INDEX IF EXISTS `att_income_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `att_expense_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `employment_year_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `expenses_year_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `expenses_income_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `income_year_idx`;--> statement-breakpoint
CREATE TABLE `attachments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`filename` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`page_number` integer DEFAULT 1 NOT NULL,
	`income_id` integer,
	`expense_id` integer,
	`employment_id` integer,
	`payload` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`income_id`) REFERENCES `income`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`expense_id`) REFERENCES `expenses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`employment_id`) REFERENCES `employment`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `att_user_idx` ON `attachments` (`user_id`);--> statement-breakpoint
CREATE INDEX `att_income_idx` ON `attachments` (`income_id`);--> statement-breakpoint
CREATE INDEX `att_expense_idx` ON `attachments` (`expense_id`);--> statement-breakpoint
CREATE INDEX `att_employment_idx` ON `attachments` (`employment_id`);--> statement-breakpoint
CREATE TABLE `employment` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`tax_year` integer NOT NULL,
	`payload` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `employment_user_year_idx` ON `employment` (`user_id`,`tax_year`);--> statement-breakpoint
CREATE TABLE `expenses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`tax_year` integer NOT NULL,
	`income_id` integer,
	`payload` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`income_id`) REFERENCES `income`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `expenses_user_year_idx` ON `expenses` (`user_id`,`tax_year`);--> statement-breakpoint
CREATE INDEX `expenses_income_idx` ON `expenses` (`income_id`);--> statement-breakpoint
CREATE TABLE `exports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`years` text NOT NULL,
	`include_receipts` integer DEFAULT true NOT NULL,
	`status` text DEFAULT 'generating' NOT NULL,
	`filename` text,
	`size_bytes` integer,
	`error` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `exports_user_idx` ON `exports` (`user_id`);--> statement-breakpoint
CREATE TABLE `income` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`tax_year` integer NOT NULL,
	`payload` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `income_user_year_idx` ON `income` (`user_id`,`tax_year`);--> statement-breakpoint
CREATE TABLE `reliefs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`tax_year` integer NOT NULL,
	`expense_id` integer,
	`payload` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`expense_id`) REFERENCES `expenses`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `reliefs_user_year_idx` ON `reliefs` (`user_id`,`tax_year`);--> statement-breakpoint
CREATE TABLE `tax_reviews` (
	`user_id` text NOT NULL,
	`tax_year` integer NOT NULL,
	`reviewed_at` text DEFAULT (datetime('now')) NOT NULL,
	PRIMARY KEY(`user_id`, `tax_year`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`business_name` text,
	`currency` text DEFAULT 'NGN' NOT NULL,
	`passcode_salt` blob NOT NULL,
	`passcode_hash` blob NOT NULL,
	`dek_salt` blob NOT NULL,
	`dek_wrapped_by_passcode` blob NOT NULL,
	`recovery_salt` blob NOT NULL,
	`dek_wrapped_by_recovery` blob NOT NULL,
	`recovery_code_enc` text NOT NULL,
	`hint` text,
	`auto_lock_minutes` integer DEFAULT 10 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
