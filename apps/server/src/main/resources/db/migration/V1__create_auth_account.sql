create table auth_account (
	id uuid not null,
	username varchar(100) not null,
	password_hash varchar(200) not null,
	created_at datetime(3) not null,
	primary key (id),
	unique key uk_auth_account_username (username)
);
