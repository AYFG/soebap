create table workout_routine (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	name varchar(100) not null,
	position int not null,
	primary key (id),
	key ix_workout_routine_user (user_id, id)
);
