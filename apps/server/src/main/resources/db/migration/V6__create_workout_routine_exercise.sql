create table workout_routine_exercise (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	routine_id uuid not null,
	exercise_id uuid not null,
	position int not null,
	target_sets int not null,
	min_reps int not null,
	max_reps int not null,
	primary key (id),
	constraint fk_workout_routine_exercise_routine foreign key (routine_id) references workout_routine (id),
	constraint fk_workout_routine_exercise_exercise foreign key (exercise_id) references workout_exercise (id),
	key ix_workout_routine_exercise_user (user_id, id)
);
