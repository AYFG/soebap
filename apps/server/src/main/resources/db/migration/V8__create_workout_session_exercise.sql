create table workout_session_exercise (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	session_id uuid not null,
	exercise_id uuid not null,
	position int not null,
	target_sets int not null,
	min_reps int not null,
	max_reps int not null,
	status varchar(20) not null,
	primary key (id),
	constraint fk_workout_session_exercise_session foreign key (session_id) references workout_session (id),
	constraint fk_workout_session_exercise_exercise foreign key (exercise_id) references workout_exercise (id),
	key ix_workout_session_exercise_user (user_id, id)
);
