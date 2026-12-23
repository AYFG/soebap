package dev.soebap.mcp.application;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import dev.soebap.mcp.api.ReadTools;
import io.modelcontextprotocol.common.McpTransportContext;
import io.modelcontextprotocol.server.McpStatelessServerFeatures.SyncToolSpecification;
import io.modelcontextprotocol.spec.McpSchema.CallToolRequest;
import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import io.modelcontextprotocol.spec.McpSchema.TextContent;

import org.springframework.ai.mcp.annotation.provider.tool.SyncStatelessMcpToolProvider;
import org.springframework.stereotype.Component;

/** {@code @McpTool} 메서드를 MCP 서버와 같은 방식으로 읽는다. 이름, 설명, 입력 형식을 두 번 적지 않는다. */
@Component
class AnnotatedReadTools implements ReadTools {

	private final Map<String, SyncToolSpecification> tools;

	AnnotatedReadTools(ReviewTools review, WorkoutTools workout, NutritionTools nutrition) {
		this.tools = new SyncStatelessMcpToolProvider(List.of(review, workout, nutrition)).getToolSpecifications()
			.stream()
			// 순서가 바뀌면 프롬프트 캐시를 쓰지 못한다.
			.sorted((a, b) -> a.tool().name().compareTo(b.tool().name()))
			.collect(Collectors.toMap(each -> each.tool().name(), each -> each, (a, b) -> a, LinkedHashMap::new));
	}

	@Override
	public List<ReadTool> list() {
		return tools.values()
			.stream()
			.map(SyncToolSpecification::tool)
			.map(tool -> new ReadTool(tool.name(), tool.description(), tool.inputSchema()))
			.toList();
	}

	@Override
	public Result call(String name, Map<String, Object> arguments) {
		SyncToolSpecification tool = tools.get(name);
		if (tool == null) {
			return new Result("없는 도구입니다: " + name, true);
		}
		CallToolResult result = tool.callHandler()
			.apply(McpTransportContext.EMPTY, new CallToolRequest(name, arguments));
		String text = result.content()
			.stream()
			.filter(TextContent.class::isInstance)
			.map(content -> ((TextContent) content).text())
			.collect(Collectors.joining("\n"));
		return new Result(text, Boolean.TRUE.equals(result.isError()));
	}

}
