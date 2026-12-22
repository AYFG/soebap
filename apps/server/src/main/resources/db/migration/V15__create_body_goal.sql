create table body_goal (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	start_date date not null,
	target_weight_kg decimal(5, 2) not null,
	weekly_loss_kg decimal(4, 2) not null,
	kcal int not null,
	protein_g int not null,
	sex varchar(20) not null,
	height_cm decimal(4, 1) not null,
	birth_year int not null,
	activity varchar(20) not null,
	primary key (id),
	key ix_body_goal_user (user_id, id)
);
