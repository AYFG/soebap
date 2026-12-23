package dev.soebap.sync.web;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import dev.soebap.common.sync.SyncHandler;
import dev.soebap.sync.application.SyncHandlers;
import io.swagger.v3.core.converter.AnnotatedType;
import io.swagger.v3.core.converter.ModelConverters;
import io.swagger.v3.core.converter.ResolvedSchema;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.Discriminator;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import jakarta.validation.constraints.Digits;
import org.springdoc.core.customizers.OpenApiCustomizer;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 앱이 TypeScript 타입을 만들 규격. {@code data}의 모양이 {@code type}마다 다른 것은 코드만 보고 알 수 없으므로,
 * 등록된 {@link SyncHandler}를 보고 종류별 모양을 채워 넣는다.
 */
@Configuration(proxyBeanMethods = false)
@SuppressWarnings({ "rawtypes", "unchecked" })
class SyncOpenApiConfiguration {

	private static final String REF = "#/components/schemas/";

	@Bean
	OpenAPI openApi() {
		return new OpenAPI().info(new Info().title("쇠밥 API").version("v1"))
			.servers(List.of(new Server().url("/")))
			.components(new Components().addSecuritySchemes("deviceToken",
					new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer")))
			.security(List.of(new SecurityRequirement().addList("deviceToken")));
	}

	@Bean
	OpenApiCustomizer syncSchemas(SyncHandlers handlers) {
		return openApi -> {
			Map<String, Schema> schemas = openApi.getComponents().getSchemas();
			Schema<?> record = new Schema<>().description("type에 따라 data의 모양이 다르다");
			Discriminator discriminator = new Discriminator().propertyName("type");
			for (SyncHandler<?> handler : handlers.all()) {
				String name = addRecordSchema(schemas, handler);
				record.addOneOfItem(new Schema<>().$ref(REF + name));
				discriminator.mapping(handler.type(), REF + name);
			}
			schemas.put("SyncRecord", record.discriminator(discriminator));

			property(schemas, "UploadRequest", "changes").setItems(new Schema<>().$ref(REF + "SyncRecord"));
			property(schemas, "SnapshotPage", "items").setItems(new Schema<>().$ref(REF + "SyncRecord"));
			schemas.keySet().removeAll(List.of("SyncChange", "Item", "JsonNode"));

			schemas.values().forEach(SyncOpenApiConfiguration::allowNullInEnums);

			schemas.put("Problem", problemSchema());
			ApiResponse problem = new ApiResponse().description("오류. code로 구분한다")
				.content(new Content().addMediaType("application/problem+json",
						new MediaType().schema(new Schema<>().$ref(REF + "Problem"))));
			openApi.getPaths()
				.values()
				.forEach(path -> path.readOperations()
					.forEach(operation -> operation.getResponses().addApiResponse("default", problem)));
		};
	}

	private static String addRecordSchema(Map<String, Schema> schemas, SyncHandler<?> handler) {
		ResolvedSchema data = ModelConverters.getInstance(true)
			.readAllAsResolvedSchema(new AnnotatedType(handler.dataType()));
		data.referencedSchemas.values().forEach(SyncOpenApiConfiguration::allowNull);
		Schema<?> dataSchema = data.referencedSchemas.get(handler.dataType().getSimpleName());
		addDigits(handler.dataType(), dataSchema);
		// 모르는 필드가 있으면 거절한다.
		dataSchema.setAdditionalProperties(false);
		schemas.putAll(data.referencedSchemas);

		Map<String, Schema> properties = new LinkedHashMap<>();
		properties.put("type", typed("string")._enum(List.of(handler.type())));
		properties.put("id", typed("string").format("uuid"));
		properties.put("revision", typed("integer").format("int64").minimum(BigDecimal.ONE));
		properties.put("deleted", typed("boolean"));
		properties.put("data", new Schema<>().$ref(REF + handler.dataType().getSimpleName()));

		String name = handler.dataType().getSimpleName().replaceFirst("Data$", "Record");
		schemas.put(name, typed("object").properties(properties).required(List.copyOf(properties.keySet())));
		return name;
	}

	/** {@code @Digits}는 라이브러리가 규격에 옮기지 않는다. 범위와 자릿수를 직접 적는다. */
	private static void addDigits(Class<?> dataType, Schema<?> schema) {
		for (Field field : dataType.getDeclaredFields()) {
			Digits digits = field.getAnnotation(Digits.class);
			if (digits == null) {
				continue;
			}
			Schema<?> property = schema.getProperties().get(field.getName());
			BigDecimal limit = BigDecimal.TEN.pow(digits.integer()).subtract(BigDecimal.ONE.movePointLeft(digits.fraction()));
			if (property.getMaximum() == null) {
				property.setMaximum(limit);
			}
			if (property.getMinimum() == null) {
				property.setMinimum(limit.negate());
			}
			property.setDescription("소수 %d자리까지".formatted(digits.fraction()));
		}
	}

	/** 필수가 아닌 필드는 {@code null}일 수 있다. */
	private static void allowNull(Schema<?> schema) {
		if (schema.getProperties() == null) {
			return;
		}
		List<String> required = (schema.getRequired() != null) ? schema.getRequired() : List.of();
		schema.getProperties().forEach((name, property) -> {
			if (!required.contains(name)) {
				property.addType("null");
			}
		});
	}

	/** 비울 수 있는 필드의 {@code enum}에 {@code null}이 없으면 엄격한 검사기가 빈 값을 거절한다. */
	private static void allowNullInEnums(Schema<?> schema) {
		if (schema.getProperties() == null) {
			return;
		}
		schema.getProperties().values().forEach(property -> {
			if (property.getEnum() != null && property.getTypes() != null && property.getTypes().contains("null")) {
				property.getEnum().add(null);
			}
		});
	}

	private static Schema problemSchema() {
		Map<String, Schema> properties = new LinkedHashMap<>();
		properties.put("code", typed("string"));
		properties.put("status", typed("integer"));
		properties.put("detail", typed("string"));
		return typed("object").properties(properties)
			.required(List.of("status", "code"));
	}

	private static Schema typed(String type) {
		Schema schema = new Schema<>();
		schema.addType(type);
		return schema;
	}

	private static Schema property(Map<String, Schema> schemas, String schema, String property) {
		return (Schema) schemas.get(schema).getProperties().get(property);
	}

}
