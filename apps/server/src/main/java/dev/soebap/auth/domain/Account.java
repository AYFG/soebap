package dev.soebap.auth.domain;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** 로그인 계정. 비밀번호는 bcrypt 해시만 저장한다. */
@Entity
@Table(name = "auth_account")
public class Account {

	@Id
	private UUID id;

	private String username;

	private String passwordHash;

	private Instant createdAt;

	protected Account() {
	}

	public Account(UUID id, String username, String passwordHash, Instant createdAt) {
		this.id = id;
		this.username = username;
		this.passwordHash = passwordHash;
		this.createdAt = createdAt;
	}

	public void changePassword(String passwordHash) {
		this.passwordHash = passwordHash;
	}

	public UUID id() {
		return id;
	}

	public String username() {
		return username;
	}

	public String passwordHash() {
		return passwordHash;
	}

}
