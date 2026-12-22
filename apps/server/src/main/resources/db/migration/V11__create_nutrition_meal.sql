create table nutrition_meal (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	slot varchar(20) not null,
	status varchar(20) not null,
	date date not null,
	eaten_at datetime(3),
	note varchar(1000),
	primary key (id),
	key ix_nutrition_meal_user (user_id, id)
);
