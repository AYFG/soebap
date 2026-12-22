-- Spring Authorization Server가 정한 테이블이다. 이름을 바꿀 수 없어 모듈 접두어 규칙의 예외로 둔다.
-- 토큰은 대소문자를 구분해 비교해야 하므로 _bin 정렬을 쓴다.
create table oauth2_authorization_consent (
	registered_client_id varchar(100) not null,
	principal_name varchar(200) not null,
	authorities varchar(1000) not null,
	primary key (registered_client_id, principal_name)
) character set utf8mb4 collate utf8mb4_bin;
