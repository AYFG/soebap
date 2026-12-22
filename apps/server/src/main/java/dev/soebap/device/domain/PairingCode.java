package dev.soebap.device.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** 휴대폰을 등록할 때 한 번만 쓰는 코드. 사용자마다 하나만 두고, 쓰면 지운다. */
@Entity
@Table(name = "device_pairing_code")
public class PairingCode {

	public static final Duration LIFETIME = Duration.ofMinutes(5);

	/** 사용자마다 하나뿐이므로 사용자 id를 그대로 기본 키로 쓴다. */
	@Id
	private UUID userId;

	private String codeHash;

	private Instant expiresAt;

	protected PairingCode() {
	}

	public PairingCode(UUID userId, String codeHash, Instant now) {
		this.userId = userId;
		this.codeHash = codeHash;
		this.expiresAt = now.plus(LIFETIME);
	}

	public boolean isExpired(Instant now) {
		return !now.isBefore(expiresAt);
	}

	public UUID userId() {
		return userId;
	}

}
