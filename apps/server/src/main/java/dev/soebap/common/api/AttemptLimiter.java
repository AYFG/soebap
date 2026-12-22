package dev.soebap.common.api;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

/**
 * 정해진 시간 안의 시도 횟수를 제한한다.
 *
 * <p>확인하기 <b>전에</b> 횟수를 먼저 센다. 실패한 뒤에 세면 동시에 여러 번 시도했을 때 모두 통과한다.
 * 서버가 한 대라서 메모리에만 두며, 다시 시작하면 초기화된다.
 */
public class AttemptLimiter {

	private final int maxAttempts;

	private final Duration window;

	private final Clock clock;

	private int attempts;

	private Instant windowEndsAt = Instant.MIN;

	public AttemptLimiter(int maxAttempts, Duration window, Clock clock) {
		this.maxAttempts = maxAttempts;
		this.window = window;
		this.clock = clock;
	}

	public synchronized void acquire() {
		Instant now = clock.instant();
		if (!now.isBefore(windowEndsAt)) {
			attempts = 0;
			windowEndsAt = now.plus(window);
		}
		if (attempts >= maxAttempts) {
			throw new TooManyAttemptsException(Duration.between(now, windowEndsAt));
		}
		attempts++;
	}

	/** 성공하면 다시 처음부터 센다. */
	public synchronized void reset() {
		attempts = 0;
	}

}
