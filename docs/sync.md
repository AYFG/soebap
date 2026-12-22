# 동기화

휴대폰에서 서버로 가는 **한 방향** 동기화입니다. 여기 적힌 테이블은 설계안이며, 구현 뒤에는 Flyway 파일이 기준입니다.

## 테이블

```text
workout    workout_routine ─< workout_routine_exercise >─ workout_exercise
           workout_session ─< workout_session_exercise >─ workout_exercise
           workout_session_exercise ─< workout_set
           workout_session ─< workout_cardio

nutrition  nutrition_meal ─< nutrition_meal_item
           nutrition_saved_food

body       body_weight
           body_goal
```

| 테이블 | 주요 컬럼 |
|---|---|
| `workout_exercise` | 이름, 부위, 기구(바벨·덤벨·맨몸·기타), 바 무게(선택), 휴식 시간, 증량 단위 |
| `workout_routine` | 이름, 순서 |
| `workout_routine_exercise` | 루틴, 종목, 순서, 목표 세트, 최소·최대 횟수 |
| `workout_session` | 루틴, 시작·종료 시각(나중에 추가하면 비움), 자동 종료 여부, 날짜 |
| `workout_session_exercise` | 종목, 순서, 그날의 목표 세트와 횟수, 상태(진행·건너뜀·교체) |
| `workout_set` | 세트 번호, 무게(적은 값 그대로, 맨몸 종목은 음수 가능), 횟수, 워밍업 여부, RPE, 완료 시각 |
| `workout_cardio` | 종류, 시간, 거리(선택), 속도 단계(선택), 경사, 저항, 연결된 운동(선택), 날짜 |
| `nutrition_meal` | 끼니, 상태(먹음·안 먹음), 먹은 시각, 메모, 날짜 |
| `nutrition_meal_item` | 음식, 양, 칼로리, 단백질, 출처(직접·AI·AI 수정) |
| `nutrition_saved_food` | 음식과 기본값 |
| `body_weight` | 측정 시각, 체중, 날짜(하루에 하나) |
| `body_goal` | 목표 체중, 칼로리·단백질 목표, 계산에 쓴 신체 정보, 적용 시작일 |

### 공통 컬럼

| 컬럼 | 쓰임 |
|---|---|
| `id` | 휴대폰에서 만든 UUIDv7. 시간순이라 인덱스가 덜 흐트러집니다. |
| `user_id` | 서버가 인증 정보로 채웁니다. 휴대폰이 보낸 값은 믿지 않습니다. |
| `revision` | 고칠 때마다 1씩 증가합니다. |
| `deleted` | 삭제 표시. 실제로 지우면 삭제를 서버에 알릴 수 없습니다. |

- 시각은 UTC로 저장합니다. 날짜는 기록 당시의 휴대폰 기준 날짜입니다.
- 외래 키는 같은 모듈 안에서만 둡니다.
- 음식 사진, 분석 대기 목록, 타이머 상태는 동기화하지 않습니다.

서버에만 있는 테이블: 기기(`device`), 등록 코드, 로그인 계정과 OAuth 정보, 사진 분석 사용량.

## 업로드

```text
휴대폰                                        서버
기록 저장 + revision 증가 (한 트랜잭션)
   ├── POST /api/v1/sync/changes ──────────▶ 기기 토큰 확인
   │   [{type, id, revision, deleted, data}]  type별 SyncHandler에 전달
   │                                          revision이 더 크면 저장, 아니면 무시
   ◀── 처리한 id와 revision, 거절한 항목 ─────┤
그 revision까지 업로드 완료로 표시
```

시점: 운동 종료, 식단·체중 저장, 앱 실행, 통신 복구.

| 상황 | 처리 |
|---|---|
| 응답을 못 받아 다시 보냄 | `revision`이 같으므로 무시하고 성공으로 응답 |
| 업로드 중에 기록을 고침 | 휴대폰의 `revision`이 더 커서 다음에 다시 전송 |
| 서버가 꺼져 있음 | 휴대폰에 쌓아두고 재시도 |
| 한 항목이 잘못됨 | 그 항목과 딸린 항목만 거절하고 나머지는 저장. 앱 설정에 표시 |
| 다른 사용자의 `id`와 겹침 | 거절 |

- 상위 데이터부터 보냅니다: 종목 → 루틴 → 루틴 종목 → 운동 → 운동 종목 → 세트.
- 최신 여부는 시각이 아니라 `revision`으로 비교하므로 휴대폰 시계가 틀려도 안전합니다.

## 휴대폰 교체

1. 새 휴대폰을 등록하면 이전 휴대폰의 토큰을 중지합니다. 원본은 항상 한 대입니다.
2. `GET /api/v1/sync/snapshot`으로 전체 기록을 나눠서 받습니다. `revision`도 그대로 이어받습니다.
3. 이전 휴대폰에서 올리지 않은 기록과 음식 사진은 복구되지 않습니다. 등록 화면에서 미리 알립니다.
