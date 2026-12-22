package dev.soebap.device.domain;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

/** 등록한 휴대폰. 토큰은 해시만 저장한다. */
@Entity
public class Device {

	@Id
	private UUID id;

	private UUID userId;

	private String name;

	private String tokenHash;

	private Instant createdAt;

	private Instant revokedAt;

	protected Device() {
	}

	public Device(UUID id, UUID userId, String name, String tokenHash, Instant createdAt) {
		this.id = id;
		this.userId = userId;
		this.name = name;
		this.tokenHash = tokenHash;
		this.createdAt = createdAt;
	}

	public void revoke(Instant now) {
		if (revokedAt == null) {
			revokedAt = now;
		}
	}

	public UUID id() {
		return id;
	}

	public UUID userId() {
		return userId;
	}

}
