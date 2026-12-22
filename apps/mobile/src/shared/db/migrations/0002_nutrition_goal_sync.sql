CREATE TABLE `body_goal` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`start_date` text NOT NULL,
	`target_weight_kg` real NOT NULL,
	`weekly_loss_kg` real NOT NULL,
	`kcal` integer NOT NULL,
	`protein_g` integer NOT NULL,
	`sex` text NOT NULL,
	`height_cm` real NOT NULL,
	`birth_year` integer NOT NULL,
	`activity` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `local_meal_photo` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`slot` text,
	`taken_at` integer,
	`confirmed_at` integer
);
--> statement-breakpoint
CREATE TABLE `local_sync_rejection` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`revision` integer NOT NULL,
	`code` text NOT NULL,
	`message` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `nutrition_meal` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`slot` text NOT NULL,
	`status` text NOT NULL,
	`date` text NOT NULL,
	`eaten_at` integer,
	`note` text
);
--> statement-breakpoint
CREATE INDEX `nutrition_meal_date_idx` ON `nutrition_meal` (`date`);--> statement-breakpoint
CREATE TABLE `nutrition_meal_item` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`meal_id` text NOT NULL,
	`name` text NOT NULL,
	`amount` text NOT NULL,
	`kcal` integer,
	`protein_g` real,
	`source` text NOT NULL,
	FOREIGN KEY (`meal_id`) REFERENCES `nutrition_meal`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `nutrition_meal_item_meal_idx` ON `nutrition_meal_item` (`meal_id`);--> statement-breakpoint
CREATE TABLE `nutrition_saved_food` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`name` text NOT NULL,
	`amount` text NOT NULL,
	`kcal` integer,
	`protein_g` real
);
