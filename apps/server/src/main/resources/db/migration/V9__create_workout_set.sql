create table workout_set (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	session_exercise_id uuid not null,
	set_number int not null,
	weight_kg decimal(5, 2) not null,
	reps int not null,
	warmup boolean not null,
	rpe int,
	completed_at datetime(3),
	primary key (id),
	constraint fk_workout_set_session_exercise foreign key (session_exercise_id) references workout_session_exercise (id),
	key ix_workout_set_user (user_id, id)
);
