package dev.soebap.mcp.application;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import dev.soebap.common.api.CurrentUser;
import dev.soebap.sync.api.SyncStatus;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/** 모든 도구가 함께 쓰는 것: 누구의 기록인지, 오늘이 며칠인지, 기록이 언제 것인지. */
@Component
class Reader {

	private static final Duration STALE = Duration.ofDays(3);

	private final SyncStatus status;

	private final Clock clock;

	private final ZoneId zone;

	Reader(SyncStatus status, Clock clock, @Value("${soebap.time-zone}") ZoneId zone) {
		this.status = status;
		this.clock = clock;
		this.zone = zone;
	}

	/** 사용자는 도구의 입력이 아니라 접근 토큰에서만 얻는다. */
	UUID userId() {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof CurrentUser user) {
			return user.userId();
		}
		throw new IllegalStateException("로그인한 사용자가 없습니다");
	}

	LocalDate today() {
		return LocalDate.ofInstant(clock.instant(), zone);
	}

	/** 마지막 동기화 시각. 한 적이 없거나 오래됐으면 경고를 더한다. */
	OffsetDateTime lastSyncedAt(UUID userId, List<String> warnings) {
		Instant last = status.lastSyncedAt(userId).orElse(null);
		if (last == null) {
			warnings.add("휴대폰에서 아직 기록을 올리지 않았습니다");
			return null;
		}
		Duration age = Duration.between(last, clock.instant());
		if (age.compareTo(STALE) > 0) {
			warnings.add("마지막 동기화가 %d일 전입니다. 그 뒤의 기록은 빠져 있습니다".formatted(age.toDays()));
		}
		return last.atZone(zone).toOffsetDateTime().truncatedTo(ChronoUnit.SECONDS);
	}

}
