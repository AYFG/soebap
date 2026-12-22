-- 토큰 원문은 저장하지 않는다. token_hash는 SHA-256을 16진수로 적은 값이다.
create table device (
	id uuid not null,
	user_id uuid not null,
	name varchar(100) not null,
	token_hash char(64) character set ascii collate ascii_bin not null,
	created_at datetime(3) not null,
	revoked_at datetime(3),
	primary key (id),
	unique key uk_device_token_hash (token_hash),
	key ix_device_user (user_id)
);
