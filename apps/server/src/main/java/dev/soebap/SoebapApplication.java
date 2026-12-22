package dev.soebap;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.modulith.Modulithic;

/** 바로 아래 패키지 하나하나가 모듈이다. {@code common}은 모든 모듈이 쓰므로 모듈 테스트에서도 항상 함께 띄운다. */
@Modulithic(systemName = "쇠밥", sharedModules = "common")
@SpringBootApplication
public class SoebapApplication {

	public static void main(String[] args) {
		SpringApplication.run(SoebapApplication.class, args);
	}

}
