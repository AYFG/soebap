create table nutrition_saved_food (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	name varchar(100) not null,
	amount varchar(50) not null,
	kcal int,
	protein_g decimal(4, 1),
	primary key (id),
	key ix_nutrition_saved_food_user (user_id, id)
);
