-- 요약을 마지막으로 만들기 시작한 때. 마지막 동기화보다 뒤여야 믿을 수 있다.
create table report_weekly_build (
	user_id uuid not null,
	built_at datetime(3) not null,
	primary key (user_id)
);
