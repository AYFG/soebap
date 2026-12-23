package dev.soebap.assistant.infra;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import dev.soebap.assistant.application.AssistantModel.Answer;
import dev.soebap.assistant.application.AssistantModel.Turn;
import dev.soebap.assistant.application.MealSuggestion;
import dev.soebap.assistant.application.Question;
import dev.soebap.assistant.application.Question.Status;
import dev.soebap.common.api.ApiException;
import dev.soebap.common.api.UtcTime;
import jakarta.validation.constraints.NotNull;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** 질문과 답. 대화는 따로 표를 두지 않고 같은 {@code conversation_id}를 가진 질문의 묶음으로 본다. */
@Repository
public class QuestionStore {

	/** @param title 첫 질문의 앞부분 */
	public record Conversation(@NotNull UUID id, @NotNull String title, @NotNull Instant lastAskedAt) {
	}

	private static final String COLUMNS = "select id, conversation_id, question, status, answer, asked_at, meal_suggestions from assistant_question ";

	private final JdbcClient jdbc;

	private final JsonMapper jsonMapper;

	QuestionStore(JdbcClient jdbc, JsonMapper jsonMapper) {
		this.jdbc = jdbc;
		this.jsonMapper = jsonMapper;
	}

	public Optional<Question> find(UUID userId, UUID id) {
		return jdbc.sql(COLUMNS + "where user_id = :user and id = :id")
			.param("user", userId)
			.param("id", id)
			.query(this::question)
			.optional();
	}

	/**
	 * 답하는 중으로 바꾼다. 같은 질문이 거의 동시에 두 번 오면 하나만 통과해야 요금이 두 번 나오지 않는다. 서버가 한 대뿐이라 자바의
	 * 잠금으로 충분하다.
	 * @param abandonedBefore 이보다 먼저 시작했는데 아직 답하는 중이면 서버가 꺼져 멈춘 것으로 본다
	 */
	public synchronized void start(UUID userId, UUID id, UUID conversationId, String text, Instant now,
			Instant abandonedBefore) {
		record Row(UUID userId, UUID conversationId, Status status, LocalDateTime startedAt) {
		}
		Row row = jdbc.sql("select user_id, conversation_id, status, started_at from assistant_question where id = :id")
			.param("id", id)
			.query(Row.class)
			.optional()
			.orElse(null);
		if (row == null) {
			jdbc.sql("""
					insert into assistant_question (id, user_id, conversation_id, question, status, asked_at, started_at)
					values (:id, :user, :conversation, :question, 'RUNNING', :now, :now)
					""")
				.param("id", id)
				.param("user", userId)
				.param("conversation", conversationId)
				.param("question", text)
				.param("now", UtcTime.toColumn(now))
				.update();
			return;
		}
		if (!row.userId().equals(userId) || !row.conversationId().equals(conversationId)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "다른 질문에 이미 쓴 id입니다.");
		}
		if (row.status() == Status.ANSWERED || (row.status() == Status.RUNNING
				&& UtcTime.fromColumn(row.startedAt()).isAfter(abandonedBefore))) {
			throw new ApiException(HttpStatus.CONFLICT, "QUESTION_IN_PROGRESS", "이 질문에 이미 답하고 있습니다.");
		}
		jdbc.sql("update assistant_question set question = :question, status = 'RUNNING', started_at = :now where id = :id")
			.param("id", id)
			.param("question", text)
			.param("now", UtcTime.toColumn(now))
			.update();
	}

	/** @param answer 답을 얻지 못했으면 {@code null} */
	public void finish(UUID id, Answer answer) {
		jdbc.sql("update assistant_question set status = :status, answer = :answer, meal_suggestions = :meals where id = :id")
			.param("id", id)
			.param("status", ((answer != null) ? Status.ANSWERED : Status.FAILED).name())
			.param("answer", (answer != null) ? answer.text() : null)
			.param("meals", (answer != null && !answer.meals().isEmpty()) ? jsonMapper.writeValueAsString(answer.meals())
					: null)
			.update();
	}

	/** 답한 질문 가운데 마지막 {@code limit}개. 오래된 것부터. */
	public List<Turn> answered(UUID userId, UUID conversationId, int limit, ZoneId zone) {
		return jdbc.sql("""
				select question, answer, started_at from assistant_question
				where user_id = :user and conversation_id = :conversation and status = 'ANSWERED'
				order by asked_at desc, id desc
				limit :limit
				""")
			.param("user", userId)
			.param("conversation", conversationId)
			.param("limit", limit)
			.query((row, number) -> new Turn(
					LocalDate.ofInstant(UtcTime.fromColumn(row.getObject("started_at", LocalDateTime.class)), zone),
					row.getString("question"), row.getString("answer")))
			.list()
			.reversed();
	}

	public List<Question> conversation(UUID userId, UUID conversationId) {
		return jdbc.sql(COLUMNS + "where user_id = :user and conversation_id = :conversation order by asked_at, id")
			.param("user", userId)
			.param("conversation", conversationId)
			.query(this::question)
			.list();
	}

	/** 최근에 물은 순서로 50개. */
	public List<Conversation> conversations(UUID userId) {
		return jdbc.sql("""
				select conversation_id, title, last_asked_at from (
					select conversation_id, left(question, 100) as title,
						max(asked_at) over (partition by conversation_id) as last_asked_at,
						row_number() over (partition by conversation_id order by asked_at, id) as position
					from assistant_question
					where user_id = :user
				) as questions
				where position = 1
				order by last_asked_at desc
				limit 50
				""")
			.param("user", userId)
			.query((row, number) -> new Conversation(row.getObject("conversation_id", UUID.class),
					row.getString("title"), UtcTime.fromColumn(row.getObject("last_asked_at", LocalDateTime.class))))
			.list();
	}

	public void deleteConversation(UUID userId, UUID conversationId) {
		jdbc.sql("delete from assistant_question where user_id = :user and conversation_id = :conversation")
			.param("user", userId)
			.param("conversation", conversationId)
			.update();
	}

	private Question question(ResultSet row, int number) throws SQLException {
		String meals = row.getString("meal_suggestions");
		return new Question(row.getObject("id", UUID.class), row.getObject("conversation_id", UUID.class),
				row.getString("question"), Status.valueOf(row.getString("status")), row.getString("answer"),
				UtcTime.fromColumn(row.getObject("asked_at", LocalDateTime.class)),
				(meals != null) ? List.of(jsonMapper.readValue(meals, MealSuggestion[].class)) : null);
	}

}
