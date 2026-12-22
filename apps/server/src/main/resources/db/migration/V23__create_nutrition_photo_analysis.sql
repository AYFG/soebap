-- 사진 분석을 한 번 부를 때마다 한 줄. 사진과 결과는 남기지 않는다.
create table nutrition_photo_analysis (
	id uuid not null,
	user_id uuid not null,
	date date not null,
	requested_at datetime(3) not null,
	model varchar(100) not null,
	status varchar(20) not null,
	input_tokens bigint,
	output_tokens bigint,
	primary key (id),
	index ix_nutrition_photo_analysis_date (user_id, date)
);
