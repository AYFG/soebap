# 쇠밥 (soebap)

쇠(운동)와 밥(식단)을 휴대폰에 기록하고, Claude가 그 기록을 조회해 분석할 수 있게 하는 개인용 프로젝트입니다.

> **현재 상태: 개발 중.** 앱과 서버를 만들고 있으며, 코드는 main에 합치기 전이라 작업 브랜치에 있습니다. 단계는 [학습 기록](docs/learning/README.md)을 따릅니다.

- 앱(`apps/mobile`): 운동, 유산소, 지난 기록
- 서버(`apps/server`): 기기 등록, 운동·식단·체중 동기화, 전체 복원

## 구성

```text
안드로이드 앱 (원본)  ──변경분──▶  라즈베리파이 서버 (사본)  ◀──조회──  Claude
Expo + SQLite                    Spring Boot + MariaDB            MCP + OAuth
```

- 앱은 서버 없이도 기록, 타이머, 그래프를 모두 사용할 수 있습니다.
- 서버는 Claude 조회, 음식 사진 분석, 백업을 맡습니다.
- Claude는 기록을 조회만 할 수 있습니다.

## 기술

| 영역 | 선택 |
|---|---|
| 앱 | Expo, TypeScript, FSD, NativeWind, TanStack Query, Zustand, Drizzle, SQLite |
| 서버 | Java, Spring Boot, Spring Modulith, JPA, JdbcClient, Flyway, MariaDB |
| 연동 | MCP, OAuth 2.0, Claude API |
| 운영 | Raspberry Pi, Tailscale |

## 문서

- [제품: 기능과 규칙](docs/product.md)
- [디자인: 원칙과 모습](docs/design.md)
- [아키텍처: 앱과 서버 구조](docs/architecture.md)
- [동기화: 테이블과 흐름](docs/sync.md)
- [보안: 로그인과 토큰](docs/security.md)
- [Claude 연동: 조회 도구, 묻고 답하기, 사진 분석](docs/claude-integration.md)
- [운영: 배포와 백업](docs/operations.md)
- [결정 기록(ADR)](docs/adr/README.md)
- [학습 기록](docs/learning/README.md)
