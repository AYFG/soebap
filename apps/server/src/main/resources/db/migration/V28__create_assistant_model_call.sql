-- 질문에 답하려고 Claude를 부를 때마다 한 줄. 응답을 받지 못했으면 토큰과 금액이 비어 있다.
create table assistant_model_call (
	id uuid not null,
	user_id uuid not null,
	question_id uuid not null,
	called_at datetime(3) not null,
	model varchar(100) not null,
	outcome varchar(50) not null,
	input_tokens bigint,
	cache_write_tokens bigint,
	cache_read_tokens bigint,
	output_tokens bigint,
	cost_usd decimal(12, 6),
	primary key (id),
	index ix_assistant_model_call_called_at (user_id, called_at)
);
