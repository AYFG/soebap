package dev.soebap.mcp.api;

import java.util.List;
import java.util.Map;

/** MCP로 여는 것과 같은 조회 도구. 누구의 기록인지는 입력이 아니라 지금 인증된 사용자로 정한다. */
public interface ReadTools {

	record ReadTool(String name, String description, Map<String, Object> inputSchema) {
	}

	/** @param failed 입력이 잘못됐으면 참이고, 이때 {@code text}는 고칠 수 있는 이유다 */
	record Result(String text, boolean failed) {
	}

	List<ReadTool> list();

	Result call(String name, Map<String, Object> arguments);

}
