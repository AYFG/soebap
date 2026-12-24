CREATE TABLE `local_food_estimate` (
	`item_id` text PRIMARY KEY NOT NULL,
	`wanted` text NOT NULL,
	`error` text,
	`estimated` text NOT NULL,
	`grams` integer,
	`understood_as` text
);
