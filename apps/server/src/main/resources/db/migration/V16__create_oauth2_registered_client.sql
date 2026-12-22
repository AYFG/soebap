-- Spring Authorization Server가 정한 테이블이다. 이름을 바꿀 수 없어 모듈 접두어 규칙의 예외로 둔다.
-- 토큰은 대소문자를 구분해 비교해야 하므로 _bin 정렬을 쓴다.
create table oauth2_registered_client (
	id varchar(100) not null,
	client_id varchar(100) not null,
	client_id_issued_at datetime(3) not null,
	client_secret varchar(200),
	client_secret_expires_at datetime(3),
	client_name varchar(200) not null,
	client_authentication_methods varchar(1000) not null,
	authorization_grant_types varchar(1000) not null,
	redirect_uris varchar(1000),
	post_logout_redirect_uris varchar(1000),
	scopes varchar(1000) not null,
	client_settings varchar(2000) not null,
	token_settings varchar(2000) not null,
	primary key (id),
	unique key uk_oauth2_registered_client_client_id (client_id)
) character set utf8mb4 collate utf8mb4_bin;
