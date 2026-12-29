# 아키텍처

## 전체

```text
soebap/
├─ apps/
│  ├─ mobile/     # Expo
│  └─ server/     # Spring Boot
├─ fixtures/      # 앱과 서버가 함께 쓰는 계산 테스트 데이터
└─ docs/
```

- 휴대폰의 SQLite가 원본이고 서버는 사본입니다. → [ADR 0001](adr/0001-phone-is-source-of-truth.md)
- API 규격은 서버의 OpenAPI 문서가 기준이며, 앱의 TypeScript 타입은 여기서 생성합니다.
- 1RM, 7일 평균, 볼륨은 앱과 서버에 각각 구현하고, [같은 테스트 데이터](../fixtures/README.md)로 결과가 일치하는지 검사합니다. 무게 제안은 앱에만 있습니다.

## 앱

```text
apps/mobile/
├─ app/                  # Expo Router. 경로만 정하고 pages를 불러옴
└─ src/
   ├─ app/               # DB 초기화, 프로바이더, 테마, 동기화 시작
   ├─ pages/
   ├─ widgets/
   ├─ features/
   ├─ entities/
   └─ shared/            # db, api, ui, lib, config
```

| 레이어 | 슬라이스 |
|---|---|
| pages | `home` `active-workout` `workout-history` `cardio` `meals` `body-weight` `progress` `ask` `routines` `settings` |
| widgets | `next-routine-card` `exercise-card` `exercise-order` `exercise-picker` `workout-timer-bar` `progress-chart` `photo-thumb` |
| features: 운동 | `start-workout` `complete-set` `edit-set` `add-exercises` `swap-exercise` `skip-exercise` `reorder-exercises` `control-rest-timer` `finish-workout` `apply-progression` `add-past-workout` `delete-workout` |
| features: 기록 | `log-cardio` `log-meal` `skip-meal` `queue-meal-photo` `analyze-meal-photo` `confirm-meal-photo` `delete-meal-photo` `estimate-food` `reuse-meal` `log-body-weight` |
| features: 관리 | `edit-routine` `create-exercise` `set-goal` `pair-server` `upload-changes` `restore-data` `ask-question` |
| entities | `exercise` `routine` `workout` `workout-set` `cardio` `meal` `meal-photo` `body-weight` `goal` `setting` `server-connection` `sync-record` `question` |

- 레이어 규칙은 Steiger로 검사합니다.
- 세트 완료와 휴식 타이머처럼 서로 이어지는 기능은 `exercise-card` 위젯에서 연결합니다.
- 엔티티끼리는 ID로 연결하고, 꼭 필요할 때만 `@x` 공개 API를 씁니다.

### 상태

| 도구 | 맡는 것 |
|---|---|
| SQLite | 모든 기록, 진행 중인 운동, 타이머 종료 시각 |
| TanStack Query | SQLite 조회와 저장, 서버 통신 |
| Zustand | 입력 중인 값과 화면 상태 |

SQLite 쿼리는 오프라인에서도 멈추지 않도록 `networkMode: 'always'`로 두고, 테이블 변경 알림을 받아 관련 쿼리를 갱신합니다.

### 버전

2026-12-23에 npm 레지스트리에서 확인한 안정 버전입니다. 네이티브 모듈은 Expo SDK가 정한 버전을 따릅니다.

| 도구 | 버전 |
|---|---|
| Expo SDK / React Native / React | 58 / 0.88 / 19.3 |
| TypeScript | 6.0 (Expo SDK 58 기준) |
| Drizzle ORM / Drizzle Kit | 0.45 / 0.31 |
| TanStack Query / Zustand | 5.108 / 5.1 |
| NativeWind / Tailwind CSS | 4.2 / 3.4 (NativeWind 4가 3만 지원) |
| Steiger / FSD 플러그인 | 0.11 / 0.9 |
| 알림 | react-native-notify-kit 10.11 (보관 처리된 Notifee를 잇는 포크). 휴식 알림은 울리는 순간의 소리 모드를 봐야 해서 `modules/rest-alert`의 네이티브 코드가 맡음 |
| 카메라와 QR / 앨범 / 사진 줄이기 | expo-camera 58.0 / expo-image-picker 58.0 / expo-image-manipulator 58.0 |
| 기기 토큰 / 통신 상태 | expo-secure-store 58.0 / expo-network 58.0 |
| 파일로 내보내기 | expo-sharing 58.0 |
| 그래프 | react-native-svg 15.16 |
| API 타입 생성 | openapi-typescript 7.13 |
| 끌어서 순서 바꾸기 | react-native-reorderable-list 0.18 |
| 테스트 | Vitest 5.1. DB는 Node.js 내장 SQLite로 대신함 |
| ESLint | 9.39 (Expo 설정 기준) |

`expo-notifications`는 잠금화면에서 줄어드는 남은 시간을 지원하지 않아 쓰지 않습니다.

## 서버

계층형 모듈러 모놀리스입니다. → [ADR 0004](adr/0004-layered-modular-monolith.md)

```text
상위   assistant   mcp   report   sync
중간   workout   nutrition   body     # 서로 참조하지 않음
하위   common
접속   auth   device                  # 요청 인증을 담당
```

| 모듈 | 책임 |
|---|---|
| `workout` | 종목, 루틴, 운동, 세트, 유산소 |
| `nutrition` | 식단, 저장한 음식, 사진 분석, 영양 추정 |
| `body` | 체중, 목표 |
| `sync` | 변경분 수신, 전체 복원, 마지막 동기화 시각 |
| `report` | 주간 요약 계산, 끝난 주를 미리 계산해 두는 조회 모델 |
| `assistant` | 앱에서 묻고 답하기. Claude API를 부르고 `mcp`의 조회 도구로 기록을 읽음. 식단 제안의 영양과 그 사용량은 `nutrition`의 영양 추정에서 가져옴. 질문을 저장하기 전에 `device`에서 연결을 다시 확인함 |
| `mcp` | Claude용 조회 도구 |
| `device` | 휴대폰 등록과 기기 토큰 |
| `auth` | 로그인, Claude OAuth, 보안 설정 |
| `common` | 오류 형식, 시간, 현재 사용자, 동기화 계약 |

### 모듈 안

```text
workout/
├─ api/            # 다른 모듈에 공개하는 서비스와 DTO
├─ web/            # Controller (필요한 모듈만)
├─ application/    # 유스케이스, 트랜잭션
├─ domain/         # JPA 엔티티와 규칙
└─ infra/          # Repository, 통계 SQL
```

### 규칙

1. 다른 모듈은 `api`로만 접근합니다. 엔티티는 모듈 밖으로 내보내지 않습니다.
2. 의존은 위에서 아래로만 향하고 순환을 만들지 않습니다. Spring Modulith 테스트로 검사합니다.
3. `SyncHandler` 인터페이스는 `common`에 두고 업무 모듈이 구현합니다. `sync`는 구현체를 모아 호출하므로 기록 종류가 늘어도 바뀌지 않고, 업무 모듈도 `sync`를 참조하지 않습니다.
4. 저장은 JPA, 통계는 `JdbcClient`로 합니다.
5. 통계 조회는 `SELECT` 권한만 있는 DB 계정을 씁니다. `@ReadOnlyDatabase`를 붙인 `JdbcClient`가 이 계정으로 접속합니다.
6. 바뀌거나 실패하기 쉬운 외부 연동에만 인터페이스를 둡니다(예: `MealPhotoAnalyzer`).
7. 테이블 이름에는 모듈 이름을 접두어로 붙입니다.
8. 요청과 따로 처리할 일은 이벤트로 넘깁니다. 이벤트는 저장과 같은 트랜잭션에 DB(`EVENT_PUBLICATION`)에 적고, 받는 쪽은 두 번 받아도 결과가 같아야 합니다.
9. JDBC로 시각을 직접 읽고 쓸 때는 `UtcTime`으로 바꿉니다. `Timestamp`를 그대로 넘기면 서버 컴퓨터의 시간대로 저장됩니다.

### 테스트

| 종류 | 확인하는 것 |
|---|---|
| 단위 | 계산과 revision 판단. 스프링 없이 실행 |
| 모듈 | 모듈 하나만 띄워 실제 MariaDB(Testcontainers)로 저장과 조회 |
| 구조 | 모듈 간 참조 규칙 |
| 전체 흐름 | 등록 → 동기화 → MCP 조회, 권한 없는 요청 차단 |

### 쓰지 않는 것

Kafka, Redis, 마이크로서비스, 모듈별 DB 분리. 현재 이것들이 해결할 문제가 없습니다.

## 버전

2026-12-23에 공식 배포처에서 확인한 안정 버전입니다.

| 대상 | 버전 | 고른 이유 |
|---|---|---|
| Java | 21 | 장기 지원 |
| Spring Boot | 4.2.1 | 최신 안정 버전 |
| Spring Modulith | 2.2.0 | Spring Boot 4.2용 |
| MariaDB | 12.3.4 | 최신 장기 지원(2029년 6월까지) |
| springdoc-openapi | 3.3.0 | Spring Boot 4.2용 |
| Gradle | 9.9.4 | 최신 안정 버전 |
| Spring AI | 2.1.1 | Spring Boot 4.2용. MCP 서버를 상태 없는 방식(`STATELESS`)으로 씀 |
| mcp-security | 0.1.15 | Spring AI 2.1용. 아직 1.0 전이라 올릴 때 아래 항목을 다시 확인 |
| anthropic-java | 3.26.0 | Claude API 공식 SDK. 실행 파일이 약 60MB 커짐 |
| webauthn4j-test | 0.32.1 | Spring Security의 패스키 기능과 같은 버전. 테스트에만 씀 |

Hibernate, Flyway, Testcontainers, MariaDB 드라이버는 Spring Boot가 정한 버전을 씁니다.

### Spring AI와 mcp-security

함께 쓸 수 있습니다. 등록(DCR) → 승인 → PKCE → 토큰 → 갱신 → `/mcp` 호출을 실제 HTTP로 돌려 확인했습니다. 다만 그대로 쓰면 아래가 [보안 문서](security.md#claude-연결)와 맞지 않아 `auth` 모듈에서 채웁니다.

| 그대로 쓰면 | 채운 것 |
|---|---|
| 비밀값이 없는 클라이언트에게 갱신 토큰을 주지 않아 한 시간마다 다시 승인해야 함 | 갱신 토큰을 발급하고, 쓸 때마다 교체 |
| 범위(scope) 없이 요청하면 승인 화면을 건너뜀 | 범위가 없으면 거절 |
| 어떤 돌아갈 주소로든 등록할 수 있음 | Claude 주소와 loopback만 허용 |
| 등록하는 쪽이 권한 종류를 정함 | 이름과 돌아갈 주소만 받고 나머지는 서버가 정함 |
| 토큰의 대상(audience)을 요청에 적힌 대로 넣음 | 항상 이 서버의 MCP 주소 |
| 주소 검증기가 로그인 전에 검사하는 필터에는 걸리지 않음 | 같은 검증기를 두 곳에 지정 |

- MariaDB에서는 OAuth 테이블의 `blob` 열을 `text`로 만들어야 저장됩니다.
- OAuth와 패스키 테이블(`oauth2_*`, `user_entities`, `user_credentials`)과 이벤트 테이블(`EVENT_PUBLICATION`)은 라이브러리가 이름을 정하므로 접두어 규칙의 예외입니다.
- 접근 토큰에 서명하는 키는 시작할 때마다 새로 만들고 저장하지 않습니다. 서버를 다시 시작하면 Claude가 갱신 토큰으로 새 토큰을 받습니다.
