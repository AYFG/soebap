-- 몸 정보 없이 칼로리만 정한 목표. weekly_loss_kg가 음수면 체중을 늘리는 목표다.
alter table body_goal
	modify target_weight_kg decimal(5, 2),
	modify weekly_loss_kg decimal(4, 2),
	modify protein_g int,
	modify sex varchar(20),
	modify height_cm decimal(4, 1),
	modify birth_year int,
	modify activity varchar(20);
