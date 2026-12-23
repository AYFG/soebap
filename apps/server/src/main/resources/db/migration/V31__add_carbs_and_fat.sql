-- 탄수화물과 지방. 예전 기록에는 값이 없다.
alter table nutrition_meal_item
	add column carbs_g decimal(4, 1) after protein_g,
	add column fat_g decimal(4, 1) after carbs_g;
alter table nutrition_saved_food
	add column carbs_g decimal(4, 1) after protein_g,
	add column fat_g decimal(4, 1) after carbs_g;
alter table report_weekly_summary
	add column avg_carbs_g double after avg_protein_g,
	add column avg_fat_g double after avg_carbs_g,
	add column carbs_fat_days int not null default 0 after avg_fat_g;
