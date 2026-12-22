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
| pages | `home` `active-workout` `workout-history` `cardio` `meals` `progress` `routines` `settings` |
| widgets | `next-routine-card` `exercise-card` `exercise-order` `exercise-picker` `workout-timer-bar` `meal-day-list` `progress-chart` `goal-summary` |
| features: 운동 | `start-workout` `complete-set` `edit-set` `swap-exercise` `skip-exercise` `reorder-exercises` `control-rest-timer` `finish-workout` `apply-progression` `add-past-workout` `delete-workout` |
| features: 기록 | `log-cardio` `log-meal` `skip-meal` `analyze-meal-photo` `reuse-meal` `log-body-weight` |
| features: 관리 | `edit-routine` `create-exercise` `set-goal` `pair-server` `restore-data` |
| entities | `exercise` `routine` `workout` `workout-set` `cardio` `meal` `body-weight` `goal` `setting` |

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
| 알림 | react-native-notify-kit 10.11 (보관 처리된 Notifee를 잇는 포크) |
| 끌어서 순서 바꾸기 | react-native-reorderable-list 0.18 |
| 테스트 | Vitest 5.1. DB는 Node.js 내장 SQLite로 대신함 |
| ESLint | 9.39 (Expo 설정 기준) |

`expo-notifications`는 잠금화면에서 줄어드는 남은 시간을 지원하지 않아 쓰지 않습니다.

## 서버

계층형 모듈러 모놀리스입니다. → [ADR 0004](adr/0004-layered-modular-monolith.md)

```text
상위   mcp   report   sync
중간   workout   nutrition   body     # 서로 참조하지 않음
하위   common
접속   auth   device                  # 요청 인증을 담당
```

| 모듈 | 책임 |
|---|---|
| `workout` | 종목, 루틴, 운동, 세트, 유산소 |
| `nutrition` | 식단, 저장한 음식, 사진 분석 |
| `body` | 체중, 목표 |
| `sync` | 변경분 수신, 전체 복원 |
| `report` | 주간 요약 조회 모델 (5단계) |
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
5. 통계 조회는 `SELECT` 권한만 있는 DB 계정을 씁니다.
6. 바뀌거나 실패하기 쉬운 외부 연동에만 인터페이스를 둡니다(예: `MealPhotoAnalyzer`).
7. 테이블 이름에는 모듈 이름을 접두어로 붙입니다.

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

Hibernate, Flyway, Testcontainers, MariaDB 드라이버는 Spring Boot가 정한 버전을 씁니다.

## 미정

- Spring AI와 `mcp-security`의 조합 검증 (3단계 시작 전에 확인)
