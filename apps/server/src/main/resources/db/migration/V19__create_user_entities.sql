-- Spring Security의 패스키 기능이 정한 테이블이다. 이름을 바꿀 수 없어 모듈 접두어 규칙의 예외로 둔다.
create table user_entities (
	id varchar(200) not null,
	name varchar(100) not null,
	display_name varchar(200),
	primary key (id),
	unique key uk_user_entities_name (name)
);
