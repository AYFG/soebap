PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_body_goal` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`start_date` text NOT NULL,
	`kcal` integer NOT NULL,
	`target_weight_kg` real,
	`weekly_loss_kg` real,
	`protein_g` integer,
	`sex` text,
	`height_cm` real,
	`birth_year` integer,
	`activity` text
);
--> statement-breakpoint
INSERT INTO `__new_body_goal`("id", "revision", "deleted", "uploaded_revision", "start_date", "kcal", "target_weight_kg", "weekly_loss_kg", "protein_g", "sex", "height_cm", "birth_year", "activity") SELECT "id", "revision", "deleted", "uploaded_revision", "start_date", "kcal", "target_weight_kg", "weekly_loss_kg", "protein_g", "sex", "height_cm", "birth_year", "activity" FROM `body_goal`;--> statement-breakpoint
DROP TABLE `body_goal`;--> statement-breakpoint
ALTER TABLE `__new_body_goal` RENAME TO `body_goal`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__new_workout_session` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`routine_id` text,
	`started_at` integer,
	`ended_at` integer,
	`auto_ended` integer DEFAULT false NOT NULL,
	`date` text NOT NULL,
	FOREIGN KEY (`routine_id`) REFERENCES `workout_routine`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_workout_session`("id", "revision", "deleted", "uploaded_revision", "routine_id", "started_at", "ended_at", "auto_ended", "date") SELECT "id", "revision", "deleted", "uploaded_revision", "routine_id", "started_at", "ended_at", "auto_ended", "date" FROM `workout_session`;--> statement-breakpoint
DROP TABLE `workout_session`;--> statement-breakpoint
ALTER TABLE `__new_workout_session` RENAME TO `workout_session`;--> statement-breakpoint
CREATE INDEX `workout_session_date_idx` ON `workout_session` (`date`);