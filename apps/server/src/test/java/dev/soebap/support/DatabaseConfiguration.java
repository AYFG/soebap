package dev.soebap.support;

import java.util.Map;

import org.testcontainers.mariadb.MariaDBContainer;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;

/** 실제 MariaDB를 컨테이너로 띄우고 접속 정보를 스프링에 넘긴다. 테스트가 끝나면 사라진다. */
@TestConfiguration(proxyBeanMethods = false)
public class DatabaseConfiguration {

	/** 한 프로세스의 테스트가 함께 쓴다. 컨텍스트마다 새로 띄우면 느리다. 데이터는 메모리에만 둔다. */
	private static final MariaDBContainer DATABASE = new MariaDBContainer("mariadb:12.3.4")
		.withTmpFs(Map.of("/var/lib/mysql", "rw"));

	@Bean(destroyMethod = "")
	@ServiceConnection
	MariaDBContainer database() {
		return DATABASE;
	}

}
