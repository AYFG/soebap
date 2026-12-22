package dev.soebap;

import java.net.http.HttpResponse;
import java.util.Base64;
import java.util.List;

import com.webauthn4j.data.AuthenticatorAssertionResponse;
import com.webauthn4j.data.AuthenticatorAttestationResponse;
import com.webauthn4j.data.AuthenticatorSelectionCriteria;
import com.webauthn4j.data.PublicKeyCredential;
import com.webauthn4j.data.PublicKeyCredentialCreationOptions;
import com.webauthn4j.data.PublicKeyCredentialParameters;
import com.webauthn4j.data.PublicKeyCredentialRequestOptions;
import com.webauthn4j.data.PublicKeyCredentialRpEntity;
import com.webauthn4j.data.PublicKeyCredentialType;
import com.webauthn4j.data.PublicKeyCredentialUserEntity;
import com.webauthn4j.data.ResidentKeyRequirement;
import com.webauthn4j.data.UserVerificationRequirement;
import com.webauthn4j.data.attestation.statement.COSEAlgorithmIdentifier;
import com.webauthn4j.data.client.Origin;
import com.webauthn4j.data.client.challenge.DefaultChallenge;
import com.webauthn4j.test.EmulatorUtil;
import com.webauthn4j.test.authenticator.webauthn.WebAuthnAuthenticatorAdaptor;
import com.webauthn4j.test.client.ClientPlatform;
import dev.soebap.support.ClaudeClient;
import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.support.TestClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

import static dev.soebap.support.ClaudeClient.HOSTED_CALLBACK;
import static dev.soebap.support.ClaudeClient.json;
import static org.assertj.core.api.Assertions.assertThat;

/** 휴대폰이나 컴퓨터의 패스키 대신 가상의 인증 장치로 등록하고 로그인한다. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(DatabaseConfiguration.class)
class PasskeyTests {

	private static final String RP_ID = "soebap.example";

	@LocalServerPort
	int port;

	private TestClient browser;

	@BeforeEach
	void setUp() {
		browser = new TestClient(port);
	}

	@Test
	void 등록한_패스키로_로그인해_Claude를_승인한다() {
		ClientPlatform device = device("https://soebap.example");
		browser.login("tester", "test-only-long-password");
		assertThat(register(device).statusCode()).isEqualTo(200);

		TestClient other = new TestClient(port);
		HttpResponse<String> login = login(other, device);
		assertThat(login.statusCode()).isEqualTo(200);
		assertThat(other.get("/connect", null).uri().getPath()).isEqualTo("/connect");
		assertThat(other.issuePairingCode()).hasSize(10);

		// 패스키로 로그인한 사용자 정보도 DB에 저장했다가 다시 읽을 수 있어야 한다.
		ClaudeClient claude = new ClaudeClient(new TestClient(port));
		String clientId = claude.registeredClientId(HOSTED_CALLBACK);
		JsonNode tokens = claude.connect(other, clientId, HOSTED_CALLBACK);
		assertThat(claude.refresh(clientId, tokens.required("refresh_token").stringValue()).statusCode())
			.isEqualTo(200);
	}

	@Test
	void 다른_사이트에서_만든_서명은_받지_않는다() {
		browser.login("tester", "test-only-long-password");
		assertThat(register(device("https://attacker.example")).statusCode()).isNotEqualTo(200);
	}

	@Test
	void 로그인하지_않으면_패스키를_등록할_수_없다() {
		HttpResponse<String> response = browser.postJsonFrom("/login", "/webauthn/register/options", "");
		assertThat(response.statusCode()).isNotEqualTo(200);
	}

	private static ClientPlatform device(String origin) {
		return new ClientPlatform(new Origin(origin),
				new WebAuthnAuthenticatorAdaptor(EmulatorUtil.NONE_ATTESTATION_AUTHENTICATOR));
	}

	private HttpResponse<String> register(ClientPlatform device) {
		JsonNode options = json(browser.postJsonFrom("/connect", "/webauthn/register/options", ""));
		JsonNode user = options.required("user");
		PublicKeyCredential<AuthenticatorAttestationResponse, ?> created = device
			.create(new PublicKeyCredentialCreationOptions(new PublicKeyCredentialRpEntity(RP_ID, "쇠밥"),
					new PublicKeyCredentialUserEntity(decode(user.required("id")), user.required("name").stringValue(),
							user.required("displayName").stringValue()),
					new DefaultChallenge(decode(options.required("challenge"))),
					List.of(new PublicKeyCredentialParameters(PublicKeyCredentialType.PUBLIC_KEY,
							COSEAlgorithmIdentifier.ES256)),
					null, null,
					new AuthenticatorSelectionCriteria(null, ResidentKeyRequirement.REQUIRED,
							UserVerificationRequirement.REQUIRED),
					null, null));
		return browser.postJsonFrom("/connect", "/webauthn/register", """
				{"publicKey":{"label":"가상의 패스키","credential":{"id":"%1$s","rawId":"%1$s","type":"public-key",
				 "response":{"attestationObject":"%2$s","clientDataJSON":"%3$s","transports":["internal"]},
				 "clientExtensionResults":{},"authenticatorAttachment":"platform"}}}""".formatted(created.getId(),
				encode(created.getResponse().getAttestationObject()),
				encode(created.getResponse().getClientDataJSON())));
	}

	private static HttpResponse<String> login(TestClient browser, ClientPlatform device) {
		JsonNode options = json(browser.postJsonFrom("/login", "/webauthn/authenticate/options", ""));
		PublicKeyCredential<AuthenticatorAssertionResponse, ?> signed = device
			.get(new PublicKeyCredentialRequestOptions(new DefaultChallenge(decode(options.required("challenge"))),
					null, RP_ID, null, UserVerificationRequirement.REQUIRED, null));
		AuthenticatorAssertionResponse response = signed.getResponse();
		return browser.postJsonFrom("/login", "/login/webauthn", """
				{"id":"%1$s","rawId":"%1$s","type":"public-key","response":{"authenticatorData":"%2$s",
				 "clientDataJSON":"%3$s","signature":"%4$s","userHandle":"%5$s"},
				 "clientExtensionResults":{},"authenticatorAttachment":"platform"}""".formatted(signed.getId(),
				encode(response.getAuthenticatorData()), encode(response.getClientDataJSON()),
				encode(response.getSignature()), encode(response.getUserHandle())));
	}

	private static byte[] decode(JsonNode value) {
		return Base64.getUrlDecoder().decode(value.stringValue());
	}

	private static String encode(byte[] value) {
		return Base64.getUrlEncoder().withoutPadding().encodeToString(value);
	}

}
