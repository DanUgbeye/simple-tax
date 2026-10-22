CREATE TABLE `attachments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`filename` text NOT NULL,
	`original_name` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`page_number` integer DEFAULT 1 NOT NULL,
	`income_id` integer,
	`expense_id` integer,
	`employment_id` integer,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`income_id`) REFERENCES `income`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`expense_id`) REFERENCES `expenses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`employment_id`) REFERENCES `employment`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `att_income_idx` ON `attachments` (`income_id`);--> statement-breakpoint
CREATE INDEX `att_expense_idx` ON `attachments` (`expense_id`);--> statement-breakpoint
CREATE TABLE `employment` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tax_year` integer NOT NULL,
	`employer` text NOT NULL,
	`period_label` text NOT NULL,
	`gross_pay` integer NOT NULL,
	`paye_deducted` integer DEFAULT 0 NOT NULL,
	`pension` integer DEFAULT 0 NOT NULL,
	`nhf` integer DEFAULT 0 NOT NULL,
	`nhis` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `employment_year_idx` ON `employment` (`tax_year`);--> statement-breakpoint
CREATE TABLE `expenses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`tax_year` integer NOT NULL,
	`vendor` text NOT NULL,
	`description` text,
	`amount` integer NOT NULL,
	`category` text DEFAULT 'other' NOT NULL,
	`income_id` integer,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`income_id`) REFERENCES `income`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `expenses_year_idx` ON `expenses` (`tax_year`);--> statement-breakpoint
CREATE INDEX `expenses_income_idx` ON `expenses` (`income_id`);--> statement-breakpoint
CREATE TABLE `income` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`tax_year` integer NOT NULL,
	`client` text NOT NULL,
	`description` text,
	`gross_amount` integer NOT NULL,
	`wht_deducted` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `income_year_idx` ON `income` (`tax_year`);--> statement-breakpoint
CREATE TABLE `year_settings` (
	`tax_year` integer PRIMARY KEY NOT NULL,
	`annual_rent` integer DEFAULT 0 NOT NULL,
	`life_assurance` integer DEFAULT 0 NOT NULL
);
