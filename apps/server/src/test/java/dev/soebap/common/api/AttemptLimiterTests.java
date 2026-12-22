package dev.soebap.common.api;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.InstantSource;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.assertThatNoException;

class AttemptLimiterTests {

	private Instant now = Instant.parse("2030-01-01T00:00:00Z");

	private final Clock clock = ((InstantSource) () -> now).withZone(ZoneOffset.UTC);

	private final AttemptLimiter limiter = new AttemptLimiter(2, Duration.ofMinutes(5), clock);

	@Test
	void 정해진_횟수를_넘으면_막고_남은_시간을_알려준다() {
		limiter.acquire();
		limiter.acquire();
		now = now.plusSeconds(60);
		assertThatExceptionOfType(TooManyAttemptsException.class).isThrownBy(limiter::acquire)
			.satisfies(ex -> assertThat(ex.retryAfter()).hasMinutes(4));
	}

	@Test
	void 시간이_지나면_다시_시도할_수_있다() {
		limiter.acquire();
		limiter.acquire();
		now = now.plus(Duration.ofMinutes(5));
		assertThatNoException().isThrownBy(limiter::acquire);
	}

	@Test
	void 성공하면_처음부터_다시_센다() {
		limiter.acquire();
		limiter.acquire();
		limiter.reset();
		assertThatNoException().isThrownBy(limiter::acquire);
	}

}
