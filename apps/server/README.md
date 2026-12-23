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

1. `.env.example`을 `.env`로 복사하고 값을 바꿉니다. `SOEBAP_PUBLIC_URL`은 밖에서 접속할 주소입니다. 안드로이드 에뮬레이터는 `http://10.0.2.2:8080`이고, 패스키와 Claude 연결을 시험할 때는 `http://localhost:8080`입니다. 끝에 `/`를 붙이지 않습니다.
2. DB와 서버를 실행합니다. DB 포트는 이 컴퓨터에서만 접속할 수 있게 엽니다.

```sh
docker compose up -d
./gradlew bootRun
```

3. `http://localhost:8080/connect`에서 로그인하고 등록 코드를 만듭니다.

조회 전용 DB 계정(`SOEBAP_DB_READ_*`)은 DB를 처음 만들 때 [스크립트](db/create-read-only-user.sh)가 만듭니다. 그 전에 만든 개발용 DB가 있으면 `docker compose down -v`로 지우고 다시 만듭니다. 이때 그 DB의 기록도 지워집니다. 남겨야 하면 관리자 계정으로 스크립트 안의 SQL 두 줄을 실행합니다.

## 음식 사진 분석

`SOEBAP_CLAUDE_API_KEY`에 Claude API 키를 넣으면 켜집니다. 비워 두면 분석 요청에만 503으로 답하고 나머지는 그대로 동작합니다. 한 장마다 요금이 나오므로 개발할 때는 비워 둡니다. 테스트는 가짜 HTTP 서버를 쓰므로 키가 필요 없습니다.

## 영양 추정

같은 키로 켜집니다. 키가 없으면 새로 추정해야 하는 요청에만 503(`ESTIMATE_NOT_CONFIGURED`)으로 답합니다. 모델과 하루 횟수는 `.env`의 `SOEBAP_FOOD_ESTIMATE_*`로 바꿉니다. → [영양 추정](../../docs/claude-integration.md#영양-추정)

## 묻고 답하기

같은 키로 켜집니다. 키가 없으면 질문에만 503(`ASSISTANT_NOT_CONFIGURED`)으로 답합니다. 모델과 한 달에 쓸 금액은 `.env`의 `SOEBAP_ASSISTANT_*`로 바꿉니다. → [모델과 한도](../../docs/claude-integration.md#모델과-한도)

## Claude 연결 시험

이 컴퓨터의 Claude Code에서 연결할 수 있습니다. claude.ai는 인터넷에서 접속하므로 서버를 공개한 뒤에 쓸 수 있습니다.

```sh
claude mcp add --transport http soebap http://localhost:8080/mcp
```

Claude Code에서 `/mcp`를 열어 인증하면 브라우저에 승인 화면이 나옵니다. 연결 목록과 해제는 `/connect/claude`, 패스키 등록은 `/webauthn/register`에 있습니다.
