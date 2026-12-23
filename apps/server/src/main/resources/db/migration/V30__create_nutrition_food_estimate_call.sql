-- 영양을 추정하려고 Claude를 부를 때마다 한 줄. 음식 이름은 남기지 않는다. 응답을 받지 못했으면 토큰과 금액이 비어 있다.
create table nutrition_food_estimate_call (
	id uuid not null,
	user_id uuid not null,
	date date not null,
	requested_at datetime(3) not null,
	model varchar(100) not null,
	status varchar(20) not null,
	input_tokens bigint,
	output_tokens bigint,
	cost_usd decimal(12, 6),
	primary key (id),
	index ix_nutrition_food_estimate_call_date (user_id, date)
);
