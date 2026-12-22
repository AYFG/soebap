package dev.soebap.device.web;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

import dev.soebap.common.api.CurrentUser;
import dev.soebap.device.application.DevicePairingService;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;

/** 브라우저에서 휴대폰 등록용 QR 코드를 보여준다. */
@Controller
class ConnectController {

	private final DevicePairingService pairing;

	private final String publicUrl;

	ConnectController(DevicePairingService pairing, @Value("${soebap.public-url}") URI publicUrl) {
		this.pairing = pairing;
		this.publicUrl = publicUrl.toString();
	}

	@GetMapping("/connect")
	String show() {
		return "connect";
	}

	/** 코드 원문은 저장하지 않으므로 만든 응답에서 바로 보여준다. */
	@PostMapping("/connect/pairing-code")
	String issue(@AuthenticationPrincipal CurrentUser user, Model model) {
		String code = pairing.issueCode(user.userId());
		String link = "soebap://pair?url=" + URLEncoder.encode(publicUrl, StandardCharsets.UTF_8) + "&code=" + code;
		model.addAttribute("code", code);
		model.addAttribute("serverUrl", publicUrl);
		model.addAttribute("qr", QrCode.pngDataUri(link));
		return "connect";
	}

}
