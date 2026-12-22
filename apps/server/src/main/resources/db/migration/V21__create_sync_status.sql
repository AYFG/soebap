create table sync_status (
	user_id uuid not null,
	last_synced_at datetime(3) not null,
	primary key (user_id)
);
