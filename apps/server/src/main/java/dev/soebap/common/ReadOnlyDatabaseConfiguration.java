package dev.soebap.common;

import javax.sql.DataSource;

import com.zaxxer.hikari.HikariDataSource;
import dev.soebap.common.api.ReadOnlyDatabase;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.jdbc.autoconfigure.JdbcConnectionDetails;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 기본 연결과 같은 DB에 조회 전용 계정으로 한 번 더 접속한다. {@code defaultCandidate = false}라서
 * {@link ReadOnlyDatabase}를 붙인 곳에만 들어가고, JPA와 저장은 기본 연결을 그대로 쓴다.
 */
@Configuration(proxyBeanMethods = false)
class ReadOnlyDatabaseConfiguration {

	@Bean(defaultCandidate = false)
	@ReadOnlyDatabase
	HikariDataSource readOnlyDataSource(JdbcConnectionDetails database,
			@Value("${spring.datasource.hikari.connection-init-sql}") String initSql,
			@Value("${soebap.read-only-db.username}") String username,
			@Value("${soebap.read-only-db.password}") String password) {
		HikariDataSource dataSource = new HikariDataSource();
		dataSource.setPoolName("read-only");
		dataSource.setJdbcUrl(database.getJdbcUrl());
		dataSource.setUsername(username);
		dataSource.setPassword(password);
		dataSource.setConnectionInitSql(initSql);
		dataSource.setReadOnly(true);
		dataSource.setMaximumPoolSize(2);
		return dataSource;
	}

	@Bean(defaultCandidate = false)
	@ReadOnlyDatabase
	JdbcClient readOnlyJdbcClient(@ReadOnlyDatabase DataSource dataSource) {
		return JdbcClient.create(dataSource);
	}

}
