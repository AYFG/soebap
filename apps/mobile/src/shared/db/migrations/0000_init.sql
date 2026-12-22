CREATE TABLE `body_weight` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`measured_at` integer NOT NULL,
	`weight_kg` real NOT NULL,
	`date` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `body_weight_date_idx` ON `body_weight` (`date`);--> statement-breakpoint
CREATE TABLE `local_setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `local_workout_state` (
	`session_id` text PRIMARY KEY NOT NULL,
	`ordered` integer DEFAULT false NOT NULL,
	`last_input_at` integer NOT NULL,
	`rest_started_at` integer,
	`rest_ends_at` integer,
	`rest_set_id` text,
	`warmup_counts` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `workout_session`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `workout_exercise` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`name` text NOT NULL,
	`body_part` text NOT NULL,
	`equipment` text NOT NULL,
	`bar_weight_kg` real,
	`rest_seconds` integer NOT NULL,
	`increment_kg` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_routine` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`name` text NOT NULL,
	`position` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_routine_exercise` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`routine_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`target_sets` integer NOT NULL,
	`min_reps` integer NOT NULL,
	`max_reps` integer NOT NULL,
	FOREIGN KEY (`routine_id`) REFERENCES `workout_routine`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`exercise_id`) REFERENCES `workout_exercise`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `workout_routine_exercise_routine_idx` ON `workout_routine_exercise` (`routine_id`);--> statement-breakpoint
CREATE TABLE `workout_session` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`routine_id` text,
	`started_at` integer,
	`ended_at` integer,
	`auto_finished` integer DEFAULT false NOT NULL,
	`date` text NOT NULL,
	FOREIGN KEY (`routine_id`) REFERENCES `workout_routine`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `workout_session_date_idx` ON `workout_session` (`date`);--> statement-breakpoint
CREATE TABLE `workout_session_exercise` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`session_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`target_sets` integer NOT NULL,
	`min_reps` integer NOT NULL,
	`max_reps` integer NOT NULL,
	`status` text DEFAULT 'IN_PROGRESS' NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `workout_session`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`exercise_id`) REFERENCES `workout_exercise`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `workout_session_exercise_session_idx` ON `workout_session_exercise` (`session_id`);--> statement-breakpoint
CREATE INDEX `workout_session_exercise_exercise_idx` ON `workout_session_exercise` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `workout_set` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`session_exercise_id` text NOT NULL,
	`set_number` integer NOT NULL,
	`weight_kg` real NOT NULL,
	`reps` integer NOT NULL,
	`is_warmup` integer DEFAULT false NOT NULL,
	`rpe` real,
	`completed_at` integer,
	FOREIGN KEY (`session_exercise_id`) REFERENCES `workout_session_exercise`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `workout_set_session_exercise_idx` ON `workout_set` (`session_exercise_id`);