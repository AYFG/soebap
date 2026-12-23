package dev.soebap.assistant.application;

/** Claude를 한 번 부를 때 쓴 토큰. 입력은 캐시에 쓴 것과 캐시에서 읽은 것을 뺀 나머지다. */
public record TokenUsage(long input, long cacheWrite, long cacheRead, long output) {

	long prompt() {
		return input + cacheWrite + cacheRead;
	}

}
