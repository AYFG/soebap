-- 앱에서 물은 질문과 답. conversation_id가 같으면 이어진 대화다.
create table assistant_question (
	id uuid not null,
	user_id uuid not null,
	conversation_id uuid not null,
	question varchar(1000) not null,
	status varchar(20) not null,
	answer text,
	asked_at datetime(3) not null,
	started_at datetime(3) not null,
	primary key (id),
	index ix_assistant_question_conversation (user_id, conversation_id, asked_at)
);
