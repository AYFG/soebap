package dev.soebap.nutrition.application;

import dev.soebap.nutrition.application.MealPhotoAnalyzer.TokenUsage;

/** 분석 결과를 얻지 못함. 메시지에는 사진이나 음식 내용을 넣지 않는다. */
public class PhotoAnalysisException extends RuntimeException {

	public enum Reason {

		/** 답은 왔지만 쓸 수 없다. 같은 사진을 바로 다시 보내도 같을 수 있다. */
		FAILED,

		/** 정한 시간 안에 끝나지 않았다. 요금은 나올 수 있다. */
		TIMED_OUT,

		/** 분석을 시작하지 못했다. 사진 탓이 아니므로 나중에 다시 하면 된다. */
		UNAVAILABLE

	}

	private final Reason reason;

	private final TokenUsage usage;

	public PhotoAnalysisException(Reason reason, String message) {
		this(reason, message, null);
	}

	/** @param usage 실패했어도 쓴 토큰. 모르면 {@code null} */
	public PhotoAnalysisException(Reason reason, String message, TokenUsage usage) {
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
