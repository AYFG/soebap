-- 하루에 하나만 두는 규칙은 휴대폰이 지킨다. 지운 기록도 남아 있으므로 날짜에 유일 제약을 걸 수 없다.
create table body_weight (
	id uuid not null,
	user_id uuid not null,
	revision bigint not null,
	deleted boolean not null,
	date date not null,
	weight_kg decimal(5, 2) not null,
	measured_at datetime(3),
	primary key (id),
	key ix_body_weight_user (user_id, id)
);
