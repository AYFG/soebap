package dev.soebap.assistant.application;

/** 답을 얻지 못한 이유. 메시지는 로그에 남으므로 질문이나 기록을 넣지 않는다. */
public class AssistantException extends RuntimeException {

	public enum Reason {

		/** 키가 없거나 거절됐거나 크레딧이 없다. 서버 설정을 고쳐야 한다. */
		NOT_CONFIGURED,

		/** 혼잡하거나 연결되지 않는다. 나중에 되풀이하면 될 수 있다. */
		UNAVAILABLE,

		TIMED_OUT,

		/** Claude가 끝까지 답하지 않았거나 요청을 받아들이지 않았다. */
		FAILED

	}

	private final Reason reason;

	public AssistantException(Reason reason, String message) {
		super(message);
		this.reason = reason;
	}

	public Reason reason() {
		return reason;
	}

}
