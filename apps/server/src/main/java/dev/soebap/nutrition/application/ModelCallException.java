package dev.soebap.nutrition.application;

import dev.soebap.common.claude.TokenUsage;

/** Claude에게서 결과를 얻지 못함. 메시지에는 사진이나 음식 내용을 넣지 않는다. */
public class ModelCallException extends RuntimeException {

	public enum Reason {

		/** 답은 왔지만 쓸 수 없다. 바로 다시 보내도 같을 수 있다. */
		FAILED,

		/** 정한 시간 안에 끝나지 않았다. 요금은 나올 수 있다. */
		TIMED_OUT,

		/** 답을 만들기 시작하지 못했다. 나중에 다시 하면 된다. */
		UNAVAILABLE

	}

	private final Reason reason;

	private final TokenUsage usage;

	public ModelCallException(Reason reason, String message) {
		this(reason, message, null);
	}

	/** @param usage 실패했어도 쓴 토큰. 모르면 {@code null} */
	public ModelCallException(Reason reason, String message, TokenUsage usage) {
		super(message);
		this.reason = reason;
		this.usage = usage;
	}

	public Reason reason() {
		return reason;
	}

	public TokenUsage usage() {
		return usage;
	}

}
