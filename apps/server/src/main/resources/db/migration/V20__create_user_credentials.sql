-- Spring Security의 패스키 기능이 정한 테이블이다. 이름을 바꿀 수 없어 모듈 접두어 규칙의 예외로 둔다.
create table user_credentials (
	credential_id varchar(700) character set ascii collate ascii_bin not null,
	user_entity_user_id varchar(200) not null,
	public_key blob not null,
	signature_count bigint not null,
	uv_initialized boolean not null,
	backup_eligible boolean not null,
	authenticator_transports varchar(200),
	public_key_credential_type varchar(100),
	backup_state boolean not null,
	attestation_object blob,
	attestation_client_data_json blob,
	created datetime(3) not null,
	last_used datetime(3) not null,
	label varchar(200) not null,
	primary key (credential_id),
	key ix_user_credentials_user (user_entity_user_id)
);
