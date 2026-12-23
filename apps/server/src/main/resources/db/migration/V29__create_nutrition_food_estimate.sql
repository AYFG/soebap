-- 음식 이름과 중량으로 추정한 영양. 같은 것을 다시 물으면 여기서 돌려준다. 값이 비어 있으면 추정할 수 없는 이름이다.
create table nutrition_food_estimate (
	name varchar(100) collate utf8mb4_bin not null,
	grams int not null,
	model varchar(100) not null,
	kcal int,
	protein_g decimal(4, 1),
	carbs_g decimal(5, 1),
	fat_g decimal(5, 1),
	estimated_at datetime(3) not null,
	primary key (name, grams, model)
);
