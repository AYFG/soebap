package dev.soebap.auth.web;

import java.net.URI;
import java.security.Principal;
import java.util.UUID;

import dev.soebap.auth.application.ClaudeConnections;
import dev.soebap.auth.domain.ClaudeRedirectUri;

import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.core.endpoint.OAuth2ParameterNames;
import org.springframework.security.oauth2.server.authorization.OAuth2Authorization;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;

/** Claude 연결을 승인하고, 목록을 보고, 끊는 화면. */
@Controller
@RequestMapping("/connect/claude")
class ClaudeConnectionController {

	private final ClaudeConnections connections;

	private final OAuth2AuthorizationService authorizations;

	private final RegisteredClientRepository clients;

	ClaudeConnectionController(ClaudeConnections connections, OAuth2AuthorizationService authorizations,
			RegisteredClientRepository clients) {
		this.connections = connections;
		this.authorizations = authorizations;
		this.clients = clients;
	}

	@GetMapping
	String list(Principal principal, Model model) {
		model.addAttribute("connections", connections.findAll(UUID.fromString(principal.getName())));
		return "claude";
	}

	@PostMapping("/disconnect")
	String disconnect(Principal principal, @RequestParam String id) {
		connections.disconnect(UUID.fromString(principal.getName()), id);
		return "redirect:/connect/claude";
	}

	/**
	 * 이름은 등록할 때 마음대로 적을 수 있어 믿을 수 없다. 그래서 승인하면 실제로 어디로 돌아가는지를 함께 보여준다.
	 * 주소는 화면의 주소창이 아니라 서버가 저장해 둔 요청에서 읽는다.
	 */
	@GetMapping("/consent")
	String consent(Principal principal, @RequestParam String state, Model model) {
		OAuth2Authorization pending = authorizations.findByToken(state, new OAuth2TokenType(OAuth2ParameterNames.STATE));
		if (pending == null || !pending.getPrincipalName().equals(principal.getName())) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND);
		}
		OAuth2AuthorizationRequest request = pending.getAttribute(OAuth2AuthorizationRequest.class.getName());
		RegisteredClient client = clients.findById(pending.getRegisteredClientId());
		model.addAttribute("name", client.getClientName());
		model.addAttribute("host", URI.create(request.getRedirectUri()).getHost());
		model.addAttribute("loopback", ClaudeRedirectUri.isLoopback(request.getRedirectUri()));
		model.addAttribute("clientId", client.getClientId());
		model.addAttribute("state", state);
		model.addAttribute("scope", ClaudeClientRegistration.SCOPE);
		return "claude-consent";
	}

}
