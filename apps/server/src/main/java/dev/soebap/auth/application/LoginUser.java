package dev.soebap.auth.application;

import java.util.Collection;
import java.util.UUID;

import dev.soebap.common.api.CurrentUser;

import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.userdetails.UserDetails;

/** 브라우저로 로그인한 사용자. */
record LoginUser(UUID userId, String username, String passwordHash) implements UserDetails, CurrentUser {

	@Override
	public String getUsername() {
		return username;
	}

	@Override
	public String getPassword() {
		return passwordHash;
	}

	@Override
	public Collection<? extends GrantedAuthority> getAuthorities() {
		return AuthorityUtils.createAuthorityList("ROLE_USER");
	}

	@Override
	public String toString() {
		return "LoginUser[userId=" + userId + "]";
	}

}
