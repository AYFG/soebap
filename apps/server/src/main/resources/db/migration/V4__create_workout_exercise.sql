create table workout_exercise (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	name varchar(100) not null,
	body_part varchar(20) not null,
	equipment varchar(20) not null,
	bar_weight_kg decimal(5, 2),
	rest_seconds int not null,
	increment_kg decimal(5, 2) not null,
	primary key (id),
	key ix_workout_exercise_user (user_id, id)
);
