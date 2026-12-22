create table workout_cardio (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	kind varchar(20) not null,
	date date not null,
	duration_seconds int not null,
	distance_meters int,
	speed_level decimal(4, 1),
	incline decimal(4, 1),
	resistance decimal(4, 1),
	session_id uuid,
	primary key (id),
	constraint fk_workout_cardio_session foreign key (session_id) references workout_session (id),
	key ix_workout_cardio_user (user_id, id)
);
