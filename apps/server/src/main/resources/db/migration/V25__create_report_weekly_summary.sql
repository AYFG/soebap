-- 끝난 주의 요약을 미리 계산해 둔 것. 언제든 지우고 원래 기록에서 다시 만들 수 있다.
create table report_weekly_summary (
	user_id uuid not null,
	week_start date not null,
	workouts int not null,
	sets int not null,
	volume_kg double not null,
	sets_without_volume int not null,
	cardio_count int not null,
	cardio_minutes int not null,
	cardio_km double not null,
	avg_kcal double,
	avg_protein_g double,
	ai_estimated_share double,
	foods_without_kcal int not null,
	complete_days int not null,
	target_kcal int,
	target_protein_g int,
	weight_before_kg double,
	weight_kg double,
	primary key (user_id, week_start)
);
