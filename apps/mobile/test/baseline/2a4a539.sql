-- 앱 2a4a539 의 DB 구조와 가상 기록. 이 휴대폰 버전에서 업데이트해도 기록이 남는지 보는 기준이므로 고치지 않는다.
PRAGMA foreign_keys=OFF;
CREATE TABLE `body_weight` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`measured_at` integer,
	`weight_kg` real NOT NULL,
	`date` text NOT NULL
);
CREATE TABLE `local_setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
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
CREATE TABLE `workout_routine` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`name` text NOT NULL,
	`position` integer NOT NULL
);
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
CREATE TABLE `workout_session` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`uploaded_revision` integer DEFAULT 0 NOT NULL,
	`routine_id` text NOT NULL,
	`started_at` integer,
	`ended_at` integer,
	`auto_ended` integer DEFAULT false NOT NULL,
	`date` text NOT NULL,
	FOREIGN KEY (`routine_id`) REFERENCES `workout_routine`(`id`) ON UPDATE no action ON DELETE no action
);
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
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `workout_session`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`exercise_id`) REFERENCES `workout_exercise`(`id`) ON UPDATE no action ON DELETE no action
);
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
	`rpe` integer,
	`completed_at` integer,
	FOREIGN KEY (`session_exercise_id`) REFERENCES `workout_session_exercise`(`id`) ON UPDATE no action ON DELETE no action
);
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
CREATE TABLE `local_meal_photo` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`slot` text,
	`taken_at` integer,
	`confirmed_at` integer
, `foods` text, `analysis_error` text, `draft` text);
CREATE TABLE `local_sync_rejection` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`revision` integer NOT NULL,
	`code` text NOT NULL,
	`message` text NOT NULL
);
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
CREATE TABLE `local_question` (
	`id` text PRIMARY KEY NOT NULL,
	`conversation_id` text NOT NULL,
	`question` text NOT NULL,
	`answer` text,
	`error` text,
	`asked_at` integer NOT NULL
);
CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric);
CREATE INDEX `body_weight_date_idx` ON `body_weight` (`date`);
CREATE INDEX `workout_routine_exercise_routine_idx` ON `workout_routine_exercise` (`routine_id`);
CREATE INDEX `workout_session_date_idx` ON `workout_session` (`date`);
CREATE INDEX `workout_session_exercise_session_idx` ON `workout_session_exercise` (`session_id`);
CREATE INDEX `workout_session_exercise_exercise_idx` ON `workout_session_exercise` (`exercise_id`);
CREATE INDEX `workout_set_session_exercise_idx` ON `workout_set` (`session_exercise_id`);
CREATE INDEX `workout_cardio_date_idx` ON `workout_cardio` (`date`);
CREATE INDEX `nutrition_meal_date_idx` ON `nutrition_meal` (`date`);
CREATE INDEX `nutrition_meal_item_meal_idx` ON `nutrition_meal_item` (`meal_id`);
INSERT INTO body_weight (id, revision, deleted, uploaded_revision, measured_at, weight_kg, date) VALUES ('01900000-0000-7000-8000-000000000018', 1, 0, 1, 1893500000000, 72.4, '2030-01-02');
INSERT INTO local_setting (key, value) VALUES ('baseline', '{"kept":true}');
INSERT INTO local_workout_state (session_id, ordered, last_input_at, rest_started_at, rest_ends_at, rest_set_id, warmup_counts) VALUES ('01900000-0000-7000-8000-000000000007', 1, 1893586500000, 1893586500000, 1893586620000, NULL, '{}');
INSERT INTO workout_exercise (id, revision, deleted, uploaded_revision, name, body_part, equipment, bar_weight_kg, rest_seconds, increment_kg) VALUES ('01900000-0000-7000-8000-000000000001', 1, 0, 1, '벤치프레스', 'CHEST', 'BARBELL', 20, 120, 2.5);
INSERT INTO workout_exercise (id, revision, deleted, uploaded_revision, name, body_part, equipment, bar_weight_kg, rest_seconds, increment_kg) VALUES ('01900000-0000-7000-8000-000000000002', 2, 0, 0, '풀업', 'BACK', 'BODYWEIGHT', NULL, 90, 2.5);
INSERT INTO workout_routine (id, revision, deleted, uploaded_revision, name, position) VALUES ('01900000-0000-7000-8000-000000000003', 1, 0, 1, '가슴', 0);
INSERT INTO workout_routine (id, revision, deleted, uploaded_revision, name, position) VALUES ('01900000-0000-7000-8000-000000000004', 2, 1, 2, '지운 루틴', 1);
INSERT INTO workout_routine_exercise (id, revision, deleted, uploaded_revision, routine_id, exercise_id, position, target_sets, min_reps, max_reps) VALUES ('01900000-0000-7000-8000-000000000005', 1, 0, 1, '01900000-0000-7000-8000-000000000003', '01900000-0000-7000-8000-000000000001', 0, 3, 8, 12);
INSERT INTO workout_session (id, revision, deleted, uploaded_revision, routine_id, started_at, ended_at, auto_ended, date) VALUES ('01900000-0000-7000-8000-000000000006', 3, 0, 1, '01900000-0000-7000-8000-000000000003', 1893500000000, 1893503000000, 0, '2030-01-02');
INSERT INTO workout_session (id, revision, deleted, uploaded_revision, routine_id, started_at, ended_at, auto_ended, date) VALUES ('01900000-0000-7000-8000-000000000007', 1, 0, 0, '01900000-0000-7000-8000-000000000003', 1893586400000, NULL, 0, '2030-01-03');
INSERT INTO workout_session_exercise (id, revision, deleted, uploaded_revision, session_id, exercise_id, position, target_sets, min_reps, max_reps, status) VALUES ('01900000-0000-7000-8000-000000000008', 1, 0, 1, '01900000-0000-7000-8000-000000000006', '01900000-0000-7000-8000-000000000001', 0, 3, 8, 12, 'ACTIVE');
INSERT INTO workout_session_exercise (id, revision, deleted, uploaded_revision, session_id, exercise_id, position, target_sets, min_reps, max_reps, status) VALUES ('01900000-0000-7000-8000-000000000009', 1, 0, 0, '01900000-0000-7000-8000-000000000007', '01900000-0000-7000-8000-000000000002', 0, 3, 5, 8, 'ACTIVE');
INSERT INTO workout_set (id, revision, deleted, uploaded_revision, session_exercise_id, set_number, weight_kg, reps, is_warmup, rpe, completed_at) VALUES ('01900000-0000-7000-8000-000000000010', 1, 0, 1, '01900000-0000-7000-8000-000000000008', 1, 60, 10, 0, 8, 1893500600000);
INSERT INTO workout_set (id, revision, deleted, uploaded_revision, session_exercise_id, set_number, weight_kg, reps, is_warmup, rpe, completed_at) VALUES ('01900000-0000-7000-8000-000000000011', 1, 0, 0, '01900000-0000-7000-8000-000000000009', 1, -10, 6, 0, NULL, 1893586500000);
INSERT INTO workout_cardio (id, revision, deleted, uploaded_revision, kind, date, duration_seconds, distance_meters, speed_level, incline, resistance, session_id) VALUES ('01900000-0000-7000-8000-000000000012', 1, 0, 1, 'TREADMILL', '2030-01-02', 1200, 2500, NULL, 1.5, NULL, '01900000-0000-7000-8000-000000000006');
INSERT INTO body_goal (id, revision, deleted, uploaded_revision, start_date, target_weight_kg, weekly_loss_kg, kcal, protein_g, sex, height_cm, birth_year, activity) VALUES ('01900000-0000-7000-8000-000000000019', 1, 0, 1, '2030-01-01', 70, 0.5, 2000, 130, 'MALE', 175, 1995, 'NORMAL');
INSERT INTO local_meal_photo (id, date, slot, taken_at, confirmed_at, foods, analysis_error, draft) VALUES ('01900000-0000-7000-8000-000000000020', '2030-01-02', 'LUNCH', 1893500000000, 1893500001000, '[{"name":"현미밥","amount":"1공기","kcal":300,"proteinG":6.5,"confidence":"LOW"}]', NULL, NULL);
INSERT INTO local_meal_photo (id, date, slot, taken_at, confirmed_at, foods, analysis_error, draft) VALUES ('01900000-0000-7000-8000-000000000021', '2030-01-02', NULL, NULL, NULL, '[{"name":"현미밥","amount":"1공기","kcal":300,"proteinG":6.5,"confidence":"LOW"}]', NULL, NULL);
INSERT INTO local_meal_photo (id, date, slot, taken_at, confirmed_at, foods, analysis_error, draft) VALUES ('01900000-0000-7000-8000-000000000022', '2030-01-02', 'DINNER', 1893500009000, NULL, NULL, NULL, '[{"name":"김치","amount":"100g","kcal":30,"proteinG":2,"source":"MANUAL"}]');
INSERT INTO local_sync_rejection (id, type, revision, code, message) VALUES ('01900000-0000-7000-8000-000000000010', 'workout_set', 1, 'INVALID_DATA', '값이 이상합니다');
INSERT INTO nutrition_meal (id, revision, deleted, uploaded_revision, slot, status, date, eaten_at, note) VALUES ('01900000-0000-7000-8000-000000000013', 1, 0, 1, 'LUNCH', 'EATEN', '2030-01-02', 1893500000000, NULL);
INSERT INTO nutrition_meal (id, revision, deleted, uploaded_revision, slot, status, date, eaten_at, note) VALUES ('01900000-0000-7000-8000-000000000014', 1, 0, 0, 'BREAKFAST', 'SKIPPED', '2030-01-02', NULL, NULL);
INSERT INTO nutrition_meal_item (id, revision, deleted, uploaded_revision, meal_id, name, amount, kcal, protein_g, source) VALUES ('01900000-0000-7000-8000-000000000015', 1, 0, 1, '01900000-0000-7000-8000-000000000013', '현미밥', '1공기', 300, 6.5, 'AI');
INSERT INTO nutrition_meal_item (id, revision, deleted, uploaded_revision, meal_id, name, amount, kcal, protein_g, source) VALUES ('01900000-0000-7000-8000-000000000016', 1, 0, 0, '01900000-0000-7000-8000-000000000013', '두부', '약 150g', NULL, NULL, 'MANUAL');
INSERT INTO nutrition_saved_food (id, revision, deleted, uploaded_revision, name, amount, kcal, protein_g) VALUES ('01900000-0000-7000-8000-000000000017', 1, 0, 1, '김밥', '1인분', 480, 14);
INSERT INTO local_question (id, conversation_id, question, answer, error, asked_at) VALUES ('01900000-0000-7000-8000-000000000023', '01900000-0000-7000-8000-000000000024', '이번 주 운동량 어때?', '세 번 했습니다.', NULL, 1893500000000);
INSERT INTO __drizzle_migrations (id, hash, created_at) VALUES (NULL, '', 1797953449149);
INSERT INTO __drizzle_migrations (id, hash, created_at) VALUES (NULL, '', 1797954653674);
INSERT INTO __drizzle_migrations (id, hash, created_at) VALUES (NULL, '', 1797955921378);
INSERT INTO __drizzle_migrations (id, hash, created_at) VALUES (NULL, '', 1797959910637);
INSERT INTO __drizzle_migrations (id, hash, created_at) VALUES (NULL, '', 1798019873334);
INSERT INTO __drizzle_migrations (id, hash, created_at) VALUES (NULL, '', 1798027589716);
PRAGMA foreign_keys=ON;
