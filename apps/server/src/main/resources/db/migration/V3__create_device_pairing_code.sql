-- 사용자마다 코드 하나만 둔다. 새로 만들면 덮어쓰고, 쓰면 지운다.
create table device_pairing_code (
	user_id uuid not null,
	code_hash char(64) character set ascii collate ascii_bin not null,
	expires_at datetime(3) not null,
	primary key (user_id),
	unique key uk_device_pairing_code_hash (code_hash)
);
