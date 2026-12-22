CREATE TABLE `workout_cardio` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`kind` text NOT NULL,
	`date` text NOT NULL,
	`duration_seconds` integer NOT NULL,
	`distance_meters` integer,
	`speed_level` real,
	`incline` real,
	`resistance` real,
	`session_id` text,
	FOREIGN KEY (`session_id`) REFERENCES `workout_session`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `workout_cardio_date_idx` ON `workout_cardio` (`date`);