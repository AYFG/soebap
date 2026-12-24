package dev.soebap.common.claude;

/** Claude를 한 번 부를 때 쓴 토큰. 입력은 캐시에 쓴 것과 캐시에서 읽은 것을 뺀 나머지다. */
public record TokenUsage(long input, long cacheWrite, long cacheRead, long output) {

	public long prompt() {
		return input + cacheWrite + cacheRead;
	}

	public TokenUsage plus(TokenUsage other) {
		return new TokenUsage(input + other.input, cacheWrite + other.cacheWrite, cacheRead + other.cacheRead,
				output + other.output);
	}

}
