package dev.soebap.common.sync;

/** 기록 하나를 거절한다. 나머지 기록은 계속 처리한다. */
public class SyncRejectedException extends RuntimeException {

	private final RejectionCode code;

	public SyncRejectedException(RejectionCode code, String message) {
		super(message);
		this.code = code;
	}

	public RejectionCode code() {
		return code;
	}

}
