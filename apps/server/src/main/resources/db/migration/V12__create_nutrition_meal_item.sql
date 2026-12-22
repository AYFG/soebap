create table nutrition_meal_item (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	meal_id uuid not null,
	name varchar(100) not null,
	amount varchar(50) not null,
	kcal int,
	protein_g decimal(4, 1),
	source varchar(20) not null,
	primary key (id),
	constraint fk_nutrition_meal_item_meal foreign key (meal_id) references nutrition_meal (id),
	key ix_nutrition_meal_item_user (user_id, id)
);
