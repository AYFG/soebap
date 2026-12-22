package dev.soebap.support;

import java.util.Map;

import org.testcontainers.mariadb.MariaDBContainer;
import org.testcontainers.utility.MountableFile;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;

/** 실제 MariaDB를 컨테이너로 띄우고 접속 정보를 스프링에 넘긴다. 테스트가 끝나면 사라진다. */
@TestConfiguration(proxyBeanMethods = false)
public class DatabaseConfiguration {

	/** 한 프로세스의 테스트가 함께 쓴다. 컨텍스트마다 새로 띄우면 느리다. 데이터는 메모리에만 둔다. */
	private static final MariaDBContainer DATABASE = new MariaDBContainer("mariadb:12.3.4") {

		/**
		 * 컨텍스트 하나가 닫혀도 멈추지 않는다. 나머지 컨텍스트도 닫히면서 남은 이벤트를 조회하는데, DB가 먼저 꺼지면 연결을
		 * 30초씩 기다린다. 컨테이너는 프로세스가 끝난 뒤 Testcontainers가 지운다.
		 */
		@Override
		public void stop() {
		}

	}
		.withTmpFs(Map.of("/var/lib/mysql", "rw"))
		.withEnv("SOEBAP_DB_READ_USERNAME", "soebap_read")
		.withEnv("SOEBAP_DB_READ_PASSWORD", "test-only-read-password")
		.withCopyFileToContainer(MountableFile.forHostPath("db/create-read-only-user.sh", 0755),
				"/docker-entrypoint-initdb.d/create-read-only-user.sh");

	@Bean(destroyMethod = "")
	@ServiceConnection
	MariaDBContainer database() {
		return DATABASE;
	}

}
