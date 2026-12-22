create table workout_session (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	routine_id uuid not null,
	date date not null,
	started_at datetime(3),
	ended_at datetime(3),
	auto_ended boolean not null,
	primary key (id),
	constraint fk_workout_session_routine foreign key (routine_id) references workout_routine (id),
	key ix_workout_session_user (user_id, id)
);
