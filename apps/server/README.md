# 쇠밥 서버

Spring Boot와 MariaDB로 만든 동기화 서버입니다. 구조와 규칙은 [아키텍처](../../docs/architecture.md), 주고받는 형식은 [동기화](../../docs/sync.md)에 있습니다.

## 필요한 것

- JDK 17 이상(Gradle을 실행할 때). 컴파일에 쓰는 Java 21은 없으면 Gradle이 내려받습니다.
- Docker. 테스트가 MariaDB 컨테이너를 띄웁니다.

## 테스트

```sh
./gradlew test
```

API를 바꿨다면 규격 파일을 다시 만듭니다. 만들지 않으면 테스트가 실패합니다.

```sh
./gradlew test --tests '*OpenApiTests' -PwriteOpenApi
```

## 내 컴퓨터에서 실행

1. `.env.example`을 `.env`로 복사하고 값을 바꿉니다. `SOEBAP_PUBLIC_URL`은 휴대폰이 접속할 주소입니다. 안드로이드 에뮬레이터는 `http://10.0.2.2:8080`입니다.
2. DB와 서버를 실행합니다. DB 포트는 이 컴퓨터에서만 접속할 수 있게 엽니다.

```sh
docker compose up -d
./gradlew bootRun
```

3. `http://localhost:8080/connect`에서 로그인하고 등록 코드를 만듭니다.
