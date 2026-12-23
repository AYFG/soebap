CREATE TABLE `local_question` (
	`id` text PRIMARY KEY NOT NULL,
	`conversation_id` text NOT NULL,
	`question` text NOT NULL,
	`answer` text,
	`error` text,
	`asked_at` integer NOT NULL
);
