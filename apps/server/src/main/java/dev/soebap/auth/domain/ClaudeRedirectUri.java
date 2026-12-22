package dev.soebap.auth.domain;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Set;

/**
 * 승인한 뒤 돌아갈 수 있는 주소. 아무 주소나 허용하면 다른 사이트가 Claude인 척 등록해 토큰을 가져갈 수 있다.
 */
public final class ClaudeRedirectUri {

	/** claude.ai, 데스크톱, 모바일이 함께 쓰는 주소 */
	private static final String HOSTED = "https://claude.ai/api/mcp/auth_callback";

	/** Claude Code는 사용자의 컴퓨터에서 빈 포트를 골라 기다린다. */
	private static final Set<String> LOOPBACK_HOSTS = Set.of("localhost", "127.0.0.1");

	private static final String LOOPBACK_PATH = "/callback";

	private ClaudeRedirectUri() {
	}

	public static boolean isAllowed(String uri) {
		return HOSTED.equals(uri) || isLoopback(uri);
	}

	/** 포트는 매번 바뀌므로 보지 않는다. */
	public static boolean isLoopback(String uri) {
		try {
			URI parsed = new URI(uri);
			return "http".equals(parsed.getScheme()) && parsed.getHost() != null
					&& LOOPBACK_HOSTS.contains(parsed.getHost()) && LOOPBACK_PATH.equals(parsed.getRawPath())
					&& parsed.getRawUserInfo() == null && parsed.getRawQuery() == null
					&& parsed.getRawFragment() == null;
		}
		catch (URISyntaxException ex) {
			return false;
		}
	}

}
