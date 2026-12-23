# 동기화

휴대폰에서 서버로 가는 **한 방향** 동기화입니다. 테이블의 정확한 모양은 서버의 Flyway 파일(`apps/server/src/main/resources/db/migration`)이 기준입니다.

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
| `workout_session` | 루틴(없을 수 있음), 시작·종료 시각(나중에 추가하면 비움), 자동 종료 여부, 날짜 |
| `workout_session_exercise` | 종목, 순서, 그날의 목표 세트와 횟수, 상태(진행·건너뜀·교체) |
| `workout_set` | 세트 번호, 무게(적은 값 그대로, 맨몸 종목은 음수 가능), 횟수, 워밍업 여부, RPE, 완료 시각 |
| `workout_cardio` | 종류, 시간, 거리(선택), 속도 단계(선택), 경사, 저항, 연결된 운동(선택), 날짜 |
| `nutrition_meal` | 끼니, 상태(먹음·안 먹음), 먹은 시각, 메모, 날짜 |
| `nutrition_meal_item` | 음식, 양, 칼로리, 단백질, 탄수화물, 지방, 출처(직접·AI·AI 수정) |
| `nutrition_saved_food` | 음식과 기본값 |
| `body_weight` | 측정 시각, 체중, 날짜(하루에 하나) |
| `body_goal` | 칼로리 목표, 적용 시작일, 목표 체중·단백질 목표·계산에 쓴 신체 정보(선택) |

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

서버에만 있는 테이블: 기기(`device`), 등록 코드, 마지막 동기화 시각(`sync_status`), 로그인 계정과 OAuth 정보, 사진 분석과 영양 추정 사용량, 추정해 둔 영양(`nutrition_food_estimate`), 앱에서 묻고 답한 내용과 사용량(`assistant_*`), 주간 요약(`report_*`), 처리할 이벤트.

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
   - 백업에서 돌아온 휴대폰은 `revision`이 서버와 같아도 내용이 다를 수 있습니다. 그러면 휴대폰의 것을 남기고 `revision`을 서버보다 하나 크게 올려 다시 보냅니다.
   - 가져오지 않고 올리기만 고르면, 앱이 전체 기록을 읽어 `id`가 같은 기록의 `revision`을 서버에 맞추고 내용이 다르면 그보다 하나 크게 올립니다. 서버는 `revision`이 큰 것만 받기 때문입니다.
   - 따로 만든 같은 종목은 하나로 모으고 나머지를 `deleted`로 올립니다. → [내보내기와 가져오기](product.md#내보내기와-가져오기)
3. 이전 휴대폰에서 올리지 않은 기록과 음식 사진은 복구되지 않습니다. 등록 화면에서 미리 알립니다.

## 내 기록 모두 지우기

서버의 사본만 지우면 휴대폰이 다시 올릴 수 있으므로, 지우면서 휴대폰의 연결도 끊습니다.

```text
휴대폰                                        서버
돌고 있는 동기화를 멈추고 새로 시작하지 않음
   ├── DELETE /api/v1/my-data ─────────────▶ 기록, 질문, 요약, 기기 토큰을 한 트랜잭션에서 지움
   ◀── 204 ───────────────────────────────────┤ 이때부터 옛 토큰의 요청은 모두 401
기기 토큰과 서버 주소를 지우고 연결 안 됨 상태로 바꿈
```

- **204를 받으면 앱은 토큰을 지웁니다.** 서버 주소와 토큰이 없으면 자동 동기화가 돌지 않으므로 다시 올라가지 않습니다. 그 전에 출발한 업로드가 늦게 도착해도 서버가 401로 거절합니다. 질문도 같습니다.
- 휴대폰의 기록을 함께 지울지는 앱이 묻습니다. 함께 지운다면 204를 받은 **다음에** 지웁니다. 먼저 지우면 서버에서 지우지 못했을 때 어느 쪽이 남았는지 알기 어렵습니다.
- 휴대폰의 기록을 남겨 두고 **나중에 다시 연결하면 남은 기록이 모두 다시 올라갑니다.** 연결은 사용자가 QR을 찍어야만 되므로 저절로 일어나지는 않습니다. 앱은 다시 연결할 때 이를 알립니다.
- 응답을 받지 못했으면 같은 요청을 다시 보냅니다. **401은 지웠다는 뜻이 아닙니다.** 앞의 요청이 끝났을 수도 있고, 지우지 못한 채 다른 휴대폰을 등록해 연결이 끊겼을 수도 있습니다. "서버에서 지웠는지 확인하지 못했다"고 알리고, 휴대폰의 기록은 지우지 않습니다. 확실히 지우려면 다시 연결해 한 번 더 지웁니다.
- 한 번에 모두 지우거나, 실패하면 아무것도 지우지 않습니다. 되돌릴 수 없습니다.
- 남는 것: 로그인 계정과 패스키, Claude 연결, Claude를 부른 사용량(날짜, 모델, 토큰 수, 금액), 음식 이름별로 추정해 둔 영양(누가 물었는지는 없음). 사용량을 지우지 않는 것은 한도가 처음으로 돌아가지 않게 하기 위해서입니다. 서버 운영자가 만든 DB 백업 파일에도 남아 있습니다.

## 주고받는 형식

앱과 서버가 함께 지키는 약속입니다. 기계가 읽는 규격은 서버가 만드는 [openapi.json](openapi.json)이고, 이 절은 그 의미를 설명합니다. 예시 값은 모두 가상입니다.

### 공통

- 필드 이름은 camelCase, 요청과 응답은 JSON입니다. 요청 본문은 1MB까지(사진도 같음)이고 `Content-Length`가 있어야 합니다.
- 시각은 UTC ISO 8601(`2030-01-28T12:10:00.000Z`, 밀리초까지), 날짜는 `2030-01-28`, `id`는 소문자 UUID 문자열입니다. 올리는 기록의 시각과 날짜는 1900년부터 9999년까지입니다.
- 무게는 kg이고 소수 둘째 자리까지입니다. 계산하다 생긴 긴 소수는 반올림해서 보냅니다.
- "선택" 필드는 `null`로 보내거나 뺄 수 있습니다. 나머지는 반드시 보냅니다.
- 오류는 `application/problem+json`으로 돌려주고, 앱은 `code`로 구분합니다. `detail`은 사람이 읽는 설명입니다.

| 상태 | `code` | 뜻 |
|---|---|---|
| 400 | `INVALID_REQUEST` | 요청 전체의 형식이 잘못됨 |
| 400 | `PAIRING_CODE_INVALID` | 등록 코드가 틀렸거나, 이미 썼거나, 5분이 지남 |
| 401 | `UNAUTHORIZED` | 기기 토큰이 없거나 틀렸거나, 다른 휴대폰을 등록해 중지됨 |
| 411, 413 | `LENGTH_REQUIRED`, `REQUEST_TOO_LARGE` | 본문 길이를 모르거나 너무 큼 |
| 429 | `TOO_MANY_ATTEMPTS` | 시도가 너무 많음. `Retry-After` 초 뒤에 다시 시도 |

5xx와 통신 오류는 그대로 두었다가 나중에 같은 요청을 다시 보내면 됩니다. 사진 분석, 영양 추정, 묻고 답하기의 오류는 [아래](#사진-분석-post-apiv1meal-analyses)에서 따로 정합니다.

### 기기 등록: `POST /api/v1/devices/pair`

QR에는 `soebap://pair?url=https%3A%2F%2Fsoebap.example&code=7K3M9QX2TB`처럼 서버 주소와 일회용 코드가 들어 있습니다. 카메라를 쓸 수 없을 때를 위해 웹 화면에 주소와 코드를 글자로도 보여줍니다.

```json
{ "code": "7K3M9QX2TB", "deviceName": "내 휴대폰" }
```

```json
{ "deviceId": "01890000-0000-7000-8000-000000000001", "deviceToken": "가상의-토큰" }
```

- 이후 요청에는 `Authorization: Bearer <deviceToken>`을 붙입니다. 토큰은 이 응답에서만 볼 수 있습니다.
- 이전 휴대폰의 토큰은 이때 바로 중지됩니다.
- 서버에 가져올 기록이 있는지는 등록한 뒤 `snapshot`의 첫 쪽이 비어 있는지로 확인합니다.
- 연결을 끊을 때는 앱이 토큰을 지웁니다. 서버를 부르는 API는 없습니다.

### 업로드: `POST /api/v1/sync/changes`

```json
{
  "changes": [
    {
      "type": "workout_routine",
      "id": "01890000-0000-7000-8000-000000000010",
      "revision": 3,
      "deleted": false,
      "data": { "name": "가슴·어깨·삼두", "position": 0 }
    }
  ]
}
```

```json
{
  "applied": [
    { "type": "workout_routine", "id": "01890000-0000-7000-8000-000000000010", "revision": 3 }
  ],
  "rejected": [
    {
      "type": "workout_set",
      "id": "01890000-0000-7000-8000-000000000020",
      "revision": 1,
      "code": "INVALID_DATA",
      "message": "reps: 0 이상이어야 합니다"
    }
  ]
}
```

- 한 번에 500개까지 보냅니다. 앱은 느린 서버에서도 30초 안에 끝나게 100개씩 나눠 보냅니다. 보낸 순서대로 처리하므로 상위 데이터를 앞에 둡니다. 일부가 거절돼도 상태는 200입니다.
- `applied`에는 저장한 것과 이미 있어서 무시한 것이 함께 들어갑니다. `revision`은 휴대폰이 보낸 값입니다.
- `data`에는 바뀐 필드만이 아니라 **전체 값**을 넣습니다. `deleted`가 `true`일 때도 넣습니다. 서버가 처음 보는 기록이 이미 지워진 상태로 올 수 있기 때문입니다.
- 상위 기록을 지우면 딸린 기록도 휴대폰이 각각 `deleted`로 보냅니다. 서버가 대신 지우지 않습니다. 지운 종목과 루틴을 가리키는 지난 운동은 그대로 둡니다.
- 나중에 생긴 선택 필드(`carbsG`, `fatG` 등)를 모르는 이전 버전의 앱은 그 필드를 빼고 보내면 됩니다. 서버는 빈 값으로 저장합니다.
- **반대 방향은 되지 않습니다.** 새 앱이 `routineId`나 목표의 값을 비워 올린 기록이 하나라도 있으면, 그 값을 필수로 아는 이전 버전의 앱은 전체 복원에 실패합니다. 휴대폰에 있던 기록은 그대로이고, 앱을 새 버전으로 바꾸면 복원됩니다. 이전 버전에서 음식을 고쳐 올리면 `carbsG`와 `fatG`도 비워집니다. 그래서 앱은 빈 값을 저장할 수 있게 고친 다음에 그런 기록을 만들고, 이전 버전으로 되돌리지 않습니다.
- 모르는 필드가 있으면 거절합니다. 조용히 버리면 서버 사본에서 그 값이 빠진 것을 알 수 없습니다. 필드를 늘릴 때는 서버를 먼저 배포합니다.

| 거절 `code` | 뜻 |
|---|---|
| `UNKNOWN_TYPE` | 서버가 모르는 `type` |
| `INVALID_DATA` | 값이 빠졌거나 범위를 벗어남 |
| `PARENT_NOT_FOUND` | 가리키는 상위 기록이 서버에 없음. 상위가 거절되면 딸린 기록은 이 값으로 거절됨 |
| `ID_CONFLICT` | 다른 사용자의 `id`와 겹침 |

거절된 기록은 업로드 완료로 표시하지 않고, 다음 동기화 때 다시 보냅니다.

#### 잘못된 기록 하나가 나머지를 막지 않게

`data`, `revision`, `deleted`의 값이 잘못되면 **그 기록만** `rejected`에 들어가고 상태는 200입니다. `type`, `id`, `revision`으로 어느 기록인지 찾고, `message`는 `reps: …`처럼 필드 이름으로 시작합니다(값은 넣지 않음). 보낸 `revision`이 정수가 아니면 `0`으로 답합니다. 앱은 거절된 기록을 적어 두고 다음 묶음을 계속 올립니다.

요청 **전체**가 실패하면 서버는 어느 기록 때문인지 알려 주지 못하고, 아무것도 저장하지 않습니다.

| 응답 | 까닭 | 앱이 할 일 |
|---|---|---|
| 413 `REQUEST_TOO_LARGE` | 본문이 UTF-8로 1MB를 넘음. 본문을 읽기 전에 막으므로 안의 기록을 알 수 없음 | 아래처럼 나눠 다시 보냄 |
| 400 `INVALID_REQUEST` | JSON이 깨졌거나, 500개를 넘거나, `changes`에 `null`이 있거나, `type`이나 `id`가 글자가 아님 | 아래처럼 나눠 다시 보냄 |
| 401, 5xx, 통신 오류 | 기록의 문제가 아님 | 나누지 않음. 401은 연결 끊김, 나머지는 나중에 다시 |

나누는 방법:

1. 묶음을 순서대로 반으로 나눠 앞쪽부터 보냅니다. 또 413이나 400이면 다시 나눕니다. 상위 기록이 먼저 가야 하므로 순서는 바꾸지 않습니다.
2. 기록 하나만 보냈는데도 413이나 400이면 그 기록이 원인입니다. 서버가 거절한 것과 똑같이 휴대폰에 거절로 적고(`code`는 받은 값) 건너뜁니다.
3. 나머지를 계속 올립니다. 건너뛴 기록에 딸린 기록은 서버가 `PARENT_NOT_FOUND`로 거절합니다.

앱이 만든 기록은 이 문서의 글자 수를 지키므로 100개가 1MB를 넘지 않습니다. 파일에서 가져온 기록처럼 범위를 벗어날 수 있는 것은 휴대폰에 저장하기 전에 [type별 data](#type별-data)의 범위로 검사하는 것이 먼저이고, 나누기는 그래도 남은 경우를 위한 것입니다.

### 전체 복원: `GET /api/v1/sync/snapshot`

`?limit=500&cursor=…` 둘 다 선택입니다. `limit`은 1–500이고 기본값은 500입니다.

```json
{
  "items": [
    {
      "type": "workout_routine",
      "id": "01890000-0000-7000-8000-000000000010",
      "revision": 3,
      "deleted": false,
      "data": { "name": "가슴·어깨·삼두", "position": 0 }
    }
  ],
  "nextCursor": "d29ya291dF9yb3V0aW5l"
}
```

- `items`의 모양은 업로드의 `changes`와 같습니다. 지운 기록도 `deleted: true`로 들어 있습니다.
- 상위 데이터부터 나오므로 받은 순서대로 저장하면 됩니다.
- `nextCursor`가 `null`이면 끝입니다. 아니면 그 값을 그대로 `cursor`에 넣어 다음 쪽을 받습니다. 값의 의미는 해석하지 않습니다.

### 사진 분석: `POST /api/v1/meal-analyses`

요청 본문은 JSON이 아니라 **JPEG 파일 그대로**입니다. `Content-Type: image/jpeg`로 한 번에 한 장을 보냅니다.

- 긴 변을 1568px 정도로 줄여 다시 저장하면 보통 1MB보다 훨씬 작습니다. 더 크게 보내도 되지만 토큰이 늘어납니다.
- 앱에서 다시 저장할 때 촬영 위치 같은 부가 정보(EXIF)를 뺍니다. 서버는 받은 사진을 그대로 Claude API에 보냅니다.
- 서버는 최대 30초를 기다리므로, 앱의 시간 제한은 그보다 넉넉하게(예: 40초) 둡니다.

```json
{
  "foods": [
    { "name": "현미밥", "amount": "1공기", "kcal": 300, "proteinG": 6.5, "carbsG": 65.0, "fatG": 0.6, "confidence": "HIGH" },
    { "name": "두부조림", "amount": "약 150g", "kcal": 180, "proteinG": 13.0, "carbsG": 8.5, "fatG": 10.0, "confidence": "MEDIUM" }
  ]
}
```

- `name`, `amount`, `kcal`, `proteinG`, `carbsG`, `fatG`의 범위는 [`nutrition_meal_item`](#type별-data)과 같고, 여기서는 모두 값이 있습니다.
- `confidence`는 확신 정도로 `HIGH` `MEDIUM` `LOW`입니다. 저장하는 기록에는 없는 값입니다.
- 음식을 찾지 못하면 상태는 200이고 `foods`가 비어 있습니다.
- 결과는 이 응답에서만 볼 수 있습니다. 응답을 못 받았으면 다시 분석해야 하고, 횟수도 다시 씁니다.

| 상태 | `code` | 뜻 | 앱이 할 일 |
|---|---|---|---|
| 429 | `DAILY_LIMIT_REACHED` | 하루 횟수를 다 씀. `Retry-After`는 자정까지 남은 초 | 대기 목록에 둠 |
| 429 | `ANALYSIS_BUSY` | 이미 두 장을 분석하고 있음 | `Retry-After` 초 뒤에 다시 시도 |
| 503 | `ANALYSIS_UNAVAILABLE` | Claude API를 쓸 수 없음(혼잡, 키 없음, 연결 실패). 횟수를 쓰지 않음 | 대기 목록에 두고 나중에 다시 시도 |
| 502 | `ANALYSIS_FAILED` | 이 사진의 결과를 얻지 못함 | 확인할 사진에 두고 다시 분석하거나 직접 입력 |
| 504 | `ANALYSIS_TIMEOUT` | 30초 안에 끝나지 않음 | 위와 같음 |

502와 504는 요금이 나왔을 수 있어 횟수에 넣습니다. 앱이 저절로 반복해서 보내지 않습니다.

### 영양 추정: `POST /api/v1/food-estimates`

음식을 직접 적을 때 이름과 중량으로 칼로리와 영양소를 추정합니다. 사진 분석과 다른 요청이고, 결과를 식단으로 저장하지 않습니다.

```json
{ "foods": [{ "name": "닭가슴살", "grams": 150 }, { "name": "흰쌀밥", "grams": 210 }] }
```

```json
{
  "estimated": true,
  "foods": [
    { "name": "닭가슴살", "grams": 150, "kcal": 248, "proteinG": 46.5, "carbsG": 0.0, "fatG": 5.4 },
    { "name": "흰쌀밥", "grams": 210, "kcal": 315, "proteinG": 5.7, "carbsG": 69.3, "fatG": 0.6 }
  ]
}
```

- 한 번에 1–20개를 보냅니다. `name`은 1–100자, `grams`는 1–9999의 정수입니다. 답은 보낸 순서와 같습니다.
- 값은 100g이 아니라 **적은 중량 전체**의 것입니다. 음식이 아니거나 무엇인지 알 수 없으면 네 값이 모두 `null`입니다. 이때도 상태는 200이고, 직접 적게 안내합니다.
- `estimated`는 항상 `true`입니다. 화면에 추정값임을 표시합니다.
- 값의 이름과 자릿수가 [`nutrition_meal_item`](#type별-data)과 같아 그대로 저장할 수 있습니다. 중량이 커서 저장할 수 있는 범위를 넘으면 네 값이 모두 `null`입니다.
- 같은 이름과 중량은 서버가 저장해 둔 값을 바로 돌려줍니다. 하루 횟수를 쓰지 않고, 한도를 다 썼거나 키가 없어도 받을 수 있습니다. 보통 몇 초 안에 끝나고 서버는 최대 20초를 기다립니다. 앱의 시간 제한은 30초로 둡니다.
- 입력할 때마다 보내지 말고 이름과 중량을 다 적은 뒤에 보냅니다.

| 상태 | `code` | 뜻 | 앱이 할 일 |
|---|---|---|---|
| 503 | `ESTIMATE_NOT_CONFIGURED` | 서버에 API 키가 없음 | 직접 적게 함. 다시 보내도 같음 |
| 429 | `DAILY_LIMIT_REACHED` | 하루 횟수를 다 씀. `Retry-After`는 자정까지 남은 초 | 직접 적게 함 |
| 429 | `ESTIMATE_BUSY` | 이미 두 번을 추정하고 있음 | `Retry-After` 초 뒤에 다시 시도 |
| 503 | `ESTIMATE_UNAVAILABLE` | Claude가 혼잡하거나, 연결되지 않거나, 키가 거절됨. 횟수를 쓰지 않음 | 직접 적게 하고 다시 시도할 수 있게 함 |
| 502 | `ESTIMATE_FAILED` | 쓸 수 있는 답을 얻지 못함 | 위와 같음 |
| 504 | `ESTIMATE_TIMEOUT` | 20초 안에 끝나지 않음 | 위와 같음 |

### 묻고 답하기: `/api/v1/assistant`

기록에 대해 묻고 답을 받습니다. 답은 서버가 Claude API를 불러 만들고, 서버에 동기화된 기록만 봅니다. 질문하기 전에 변경분을 먼저 올리면 방금 적은 기록도 답에 들어갑니다.

| 요청 | 하는 일 |
|---|---|
| `POST /questions` | 묻고 답을 받음 |
| `GET /conversations` | 최근 대화 50개 |
| `GET /conversations/{id}` | 대화 하나의 질문과 답. 오래된 것부터 |
| `DELETE /conversations/{id}` | 대화 하나의 질문과 답을 지움. 되돌릴 수 없음 |
| `GET /usage` | 이번 달 사용량과 한도 |

`POST /questions`의 요청과 응답입니다.

```json
{
  "id": "01890000-0000-7000-8000-000000000001",
  "conversationId": "01890000-0000-7000-8000-000000000002",
  "question": "이번 주 운동량 어때?"
}
```

```json
{
  "id": "01890000-0000-7000-8000-000000000001",
  "conversationId": "01890000-0000-7000-8000-000000000002",
  "question": "이번 주 운동량 어때?",
  "status": "ANSWERED",
  "answer": "이번 주는 3번 운동했고 지난주 같은 요일보다 한 번 많습니다.",
  "askedAt": "2030-01-28T12:10:00.000Z"
}
```

- `id`와 `conversationId`는 앱이 UUID로 만듭니다. **새 대화는 새 `conversationId`**, 이어서 물을 때는 앞선 질문과 같은 `conversationId`를 씁니다. 대화를 따로 만드는 요청은 없습니다.
- 질문은 1–1000자입니다. 이어서 물으면 같은 대화에서 답을 받은 마지막 질문 10개까지 함께 봅니다.
- `answer`는 마크다운이 아닌 일반 글입니다. 줄바꿈과 `- `로 시작하는 줄을 그대로 보여 줍니다.
- 답이 나올 때까지 기다렸다가 한 번에 돌려줍니다. 서버는 최대 90초를 쓰므로 앱의 시간 제한은 100초로 둡니다.
- 응답을 못 받았거나 실패했으면 **같은 `id`로 다시 보냅니다.** 이미 답한 질문이면 요금 없이 저장한 답을 돌려주고, 실패한 질문이면 다시 시도합니다. 앱이 저절로 반복하지 않고 사용자가 누를 때 보냅니다.
- 앱을 닫아도 서버는 답을 끝까지 만들어 저장합니다. 다시 열면 `GET /conversations/{id}`로 볼 수 있습니다.
- `status`는 `RUNNING`(답하는 중), `ANSWERED`, `FAILED`입니다. `POST`가 200이면 항상 `ANSWERED`이고, `answer`는 이때만 있습니다.

#### 식단 제안

"점심에 닭가슴살 150g, 밥 먹었어"처럼 **이미 먹은 음식을 말하면** 응답에 `mealSuggestions`가 더 있습니다. 서버는 식단에 아무것도 저장하지 않습니다. 앱이 카드로 보여 주고, 사용자가 누르면 휴대폰에 저장한 뒤 평소처럼 동기화합니다.

```json
{
  "id": "01890000-0000-7000-8000-000000000003",
  "conversationId": "01890000-0000-7000-8000-000000000002",
  "question": "점심에 닭가슴살 150g, 밥 먹었어",
  "status": "ANSWERED",
  "answer": "닭가슴살 150g과 밥 한 공기(210g으로 짐작)로 495kcal, 단백질 40.2g입니다. 맞으면 기록에 넣어 주세요.",
  "askedAt": "2030-01-28T04:10:00.000Z",
  "mealSuggestions": [
    {
      "date": "2030-01-28",
      "slot": "LUNCH",
      "foods": [
        { "name": "닭가슴살", "grams": 150, "gramsEstimated": false, "kcal": 180, "proteinG": 34.5, "carbsG": 0.0, "fatG": 3.9, "statedValues": [] },
        { "name": "흰쌀밥", "grams": 210, "gramsEstimated": true, "kcal": 315, "proteinG": 5.7, "carbsG": 69.3, "fatG": 0.6, "statedValues": [] }
      ]
    }
  ]
}
```

- **제안이 없으면 `mealSuggestions`가 아예 없습니다.** 빈 배열이나 `null`로 오지 않습니다. 이 필드를 모르는 앱은 무시하면 됩니다.
- 끼니마다 하나씩, 1–5개입니다. "아침에 …, 점심에 …"라고 하면 둘입니다. 음식은 모두 합쳐 20개까지입니다.
- `date`는 항상 있고, 날짜를 말하지 않았으면 질문한 날입니다. 앞날은 오지 않습니다.
- `slot`은 `BREAKFAST` `LUNCH` `DINNER` `SNACK`이고, **끼니를 말하지 않았으면 `null`입니다.** 서버가 짐작하지 않으므로 앱이 고르게 합니다.
- `grams`는 항상 있습니다(1–9999). 그램 수를 말하지 않아 흔한 양으로 짐작했으면 `gramsEstimated`가 `true`입니다.
- `kcal`, `proteinG`, `carbsG`, `fatG`는 중량 전체의 값이고 [영양 추정](#영양-추정-post-apiv1food-estimates)과 같은 방법으로 구한 **추정값**입니다. 자릿수와 범위가 [`nutrition_meal_item`](#type별-data)과 같습니다. 알 수 없는 음식이거나 추정하지 못했으면 네 값이 모두 `null`이고, 제안은 그대로 옵니다.
- "200kcal짜리 빵"처럼 영양을 직접 말하면 그 값을 그대로 쓰고 나머지만 추정합니다. 말한 값의 이름이 `statedValues`에 있습니다(예: `["kcal"]`, 없으면 빈 배열). 추정하지 못했을 때도 말한 값은 옵니다. 추정한 나머지는 말한 칼로리에 맞춰 늘리거나 줄이지 않습니다.
- 저장할 때 `amount`는 `"150g"`처럼 앱이 만들고, `source`는 그대로 넣으면 `AI`, 사용자가 고쳤으면 `AI_EDITED`로 합니다. `null`인 값을 직접 적었을 때도 `AI_EDITED`입니다.
- 이어서 "밥은 300g이었어"라고 고쳐 말하면 고친 끼니 전체를 새로 제안합니다. 앞의 제안을 이미 넣었는지 서버는 모르므로, 앱은 넣은 제안을 표시해 두 번 넣지 않게 합니다.
- 같은 `id`로 다시 보내거나 `GET /conversations/{id}`로 읽어도 같은 제안이 옵니다.
- 음식의 영양을 묻기만 했거나, 앞으로 먹을 것이거나, 운동과 체중을 말했으면 제안하지 않습니다.

`GET /conversations`는 `{"conversations": [{"id", "title", "lastAskedAt"}]}`이고 `title`은 첫 질문의 앞 100자입니다. `GET /conversations/{id}`는 `{"questions": [...]}`이고 항목은 위 응답과 같습니다.

`DELETE /conversations/{id}`는 204를 돌려줍니다. 이미 없는 대화여도 204이므로 응답을 못 받았으면 다시 보내면 됩니다. 답하는 중인 질문이 있으면 그 답도 저장하지 않고, 기다리던 `POST /questions`는 404 `CONVERSATION_NOT_FOUND`를 받습니다. 다만 지우는 순간에 막 도착한 질문은 새 대화로 저장될 수 있으므로, 앱은 답을 기다리는 대화를 지우지 못하게 합니다. 사용량과 금액은 줄지 않습니다.

```json
{
  "configured": true,
  "month": "2030-01",
  "questions": 12,
  "inputTokens": 84000,
  "outputTokens": 9600,
  "costUsd": 0.18,
  "limitUsd": 5,
  "resetsAt": "2030-01-31T15:00:00.000Z",
  "foodEstimates": {
    "calls": 40,
    "inputTokens": 26000,
    "outputTokens": 3200,
    "costUsd": 0.0042,
    "callsToday": 3,
    "dailyLimit": 100
  }
}
```

`GET /usage`의 `configured`가 `false`면 서버에 API 키가 없는 것이므로 질문 화면 대신 안내를 보여 줍니다. 금액은 달러이고 서버가 토큰 수로 계산한 값이라 실제 청구액과 조금 다를 수 있습니다. 사진 분석은 들어가지 않습니다. `foodEstimates`는 영양 추정이 이번 달에 쓴 양이고, 위의 금액과 한도에는 들어가지 않습니다.

| 상태 | `code` | 뜻 | 앱이 할 일 |
|---|---|---|---|
| 503 | `ASSISTANT_NOT_CONFIGURED` | 서버에 API 키가 없거나, 키가 거절됐거나, 크레딧이 없음 | 서버 설정이 필요하다고 안내. 다시 보내도 같음 |
| 429 | `MONTHLY_LIMIT_REACHED` | 이번 달 한도를 다 씀. `Retry-After`는 다음 달까지 남은 초 | 다음 달에 쓸 수 있다고 안내 |
| 429 | `ASSISTANT_BUSY` | 이미 질문 두 개에 답하고 있음 | `Retry-After` 초 뒤에 다시 시도 |
| 409 | `QUESTION_IN_PROGRESS` | 같은 `id`의 질문에 답하는 중 | 잠시 뒤 `GET /conversations/{id}`로 확인 |
| 503 | `ASSISTANT_UNAVAILABLE` | Claude가 혼잡하거나 연결되지 않음 | 다시 시도 버튼 |
| 502 | `ASSISTANT_FAILED` | Claude가 답을 끝내지 못했거나 거절함 | 다시 시도하거나 질문을 바꾸게 안내 |
| 504 | `ASSISTANT_TIMEOUT` | 90초 안에 끝나지 않음 | 다시 시도 버튼 |
| 404 | `CONVERSATION_NOT_FOUND` | 없는 대화(`GET /conversations/{id}`), 또는 답하는 사이에 지운 대화 | 목록으로 돌아감 |

### `type`별 `data`

`type`은 테이블 이름과 같습니다. 순서(`position`)는 0부터, 세트 번호는 1부터입니다. 순서 번호가 겹치거나 비어도 서버는 거절하지 않습니다.

**`workout_exercise`** 종목

| 필드 | 형식 | 설명 |
|---|---|---|
| `name` | 문자열 1–100자 | |
| `bodyPart` | `CHEST` `BACK` `SHOULDERS` `LEGS` `BICEPS` `TRICEPS` `ABS` | 가슴, 등, 어깨, 하체, 이두, 삼두, 복근 |
| `equipment` | `BARBELL` `DUMBBELL` `BODYWEIGHT` `OTHER` | 바벨, 덤벨, 맨몸, 기타 |
| `barWeightKg` | 숫자 0–999.99, 선택 | 바벨이 아니면 비움 |
| `restSeconds` | 정수 0–3600 | |
| `incrementKg` | 숫자 0.01–999.99 | 증량 단위 |

`BODYWEIGHT`이면서 `ABS`인 종목(크런치, 레그레이즈)은 볼륨에 체중을 더하지 않고 1RM도 계산하지 않습니다. 이를 위한 컬럼은 따로 두지 않습니다.

**`workout_routine`** 루틴

| 필드 | 형식 | 설명 |
|---|---|---|
| `name` | 문자열 1–100자 | |
| `position` | 정수 0 이상 | A, B, C 순서 |

**`workout_routine_exercise`** 루틴 종목

| 필드 | 형식 | 설명 |
|---|---|---|
| `routineId` | UUID | 루틴 |
| `exerciseId` | UUID | 종목 |
| `position` | 정수 0 이상 | |
| `targetSets` | 정수 1–100 | |
| `minReps`, `maxReps` | 정수 1–1000 | `minReps` ≤ `maxReps` |

**`workout_session`** 운동

| 필드 | 형식 | 설명 |
|---|---|---|
| `routineId` | UUID, 선택 | 루틴. 루틴 없이 바로 한 운동이면 비움. 다음 차례를 정할 때 이런 운동은 건너뛰고 봄 |
| `date` | 날짜 | 기록 당시의 휴대폰 기준 |
| `startedAt` | 시각, 선택 | 나중에 추가한 운동이면 비움 |
| `endedAt` | 시각, 선택 | 진행 중이거나 나중에 추가한 운동이면 비움 |
| `autoEnded` | 참·거짓 | 자동 종료 여부 |

**`workout_session_exercise`** 운동 종목

| 필드 | 형식 | 설명 |
|---|---|---|
| `sessionId` | UUID | 운동 |
| `exerciseId` | UUID | 종목 |
| `position` | 정수 0 이상 | |
| `targetSets`, `minReps`, `maxReps` | 루틴 종목과 같음 | 시작할 때 복사한 값 |
| `status` | `ACTIVE` `SKIPPED` `SWAPPED` | 진행, 건너뜀, 다른 종목으로 교체됨. 새로 들어온 종목은 별도 `ACTIVE` 기록 |

**`workout_set`** 세트. 완료한 세트만 보냅니다.

| 필드 | 형식 | 설명 |
|---|---|---|
| `sessionExerciseId` | UUID | 운동 종목 |
| `setNumber` | 정수 1–1000 | 워밍업을 포함한 순서 |
| `weightKg` | 숫자 −999.99–999.99 | 적은 값 그대로. 덤벨은 한 손, 맨몸은 더한 무게 |
| `reps` | 정수 0–1000 | |
| `isWarmup` | 참·거짓 | |
| `rpe` | 정수 7–10, 선택 | RPE 없이 완료했으면 비움 |
| `completedAt` | 시각, 선택 | 나중에 추가한 세트면 비움 |

**`workout_cardio`** 유산소

| 필드 | 형식 | 설명 |
|---|---|---|
| `kind` | `TREADMILL` `OUTDOOR_RUN` `CYCLE` `ROWING` `STAIR_CLIMBER` | 러닝머신, 야외 달리기, 사이클, 로잉머신, 천국의 계단 |
| `date` | 날짜 | |
| `durationSeconds` | 정수 1–86400 | |
| `distanceMeters` | 정수 0–1000000, 선택 | |
| `speedLevel`, `incline`, `resistance` | 숫자 0–999.9, 선택 | 소수 첫째 자리까지. 기구에 나온 값 그대로 |
| `sessionId` | UUID, 선택 | 묶인 운동 |

**`nutrition_meal`** 끼니

| 필드 | 형식 | 설명 |
|---|---|---|
| `slot` | `BREAKFAST` `LUNCH` `DINNER` `SNACK` | 아침, 점심, 저녁, 간식 |
| `status` | `EATEN` `SKIPPED` | 먹음, 안 먹음 |
| `date` | 날짜 | |
| `eatenAt` | 시각, 선택 | 안 먹었거나 모르면 비움 |
| `note` | 문자열 1000자까지, 선택 | |

**`nutrition_meal_item`** 음식

| 필드 | 형식 | 설명 |
|---|---|---|
| `mealId` | UUID | 끼니 |
| `name` | 문자열 1–100자 | |
| `amount` | 문자열 1–50자 | 대략적인 양. 예: `1.5인분` |
| `kcal` | 정수 0–20000, 선택 | |
| `proteinG` | 숫자 0–999.9, 선택 | 소수 첫째 자리까지 |
| `carbsG`, `fatG` | 숫자 0–999.9, 선택 | 탄수화물과 지방. 소수 첫째 자리까지. 모르면 0이 아니라 비움 |
| `source` | `MANUAL` `AI` `AI_EDITED` | 직접, AI, AI 수정. 칼로리나 단백질을 추정했는지로 정함. 탄수화물·지방만 추정했으면 `MANUAL` |

**`nutrition_saved_food`** 저장한 음식: `name`, `amount`, `kcal`, `proteinG`, `carbsG`, `fatG`. 형식은 음식과 같습니다.

**`body_weight`** 체중

| 필드 | 형식 | 설명 |
|---|---|---|
| `date` | 날짜 | 하루에 하나. 같은 날 다시 적으면 같은 `id`를 고침 |
| `weightKg` | 숫자 1–999.99 | |
| `measuredAt` | 시각, 선택 | 나중에 채운 값이면 비움 |

**`body_goal`** 목표

| 필드 | 형식 | 설명 |
|---|---|---|
| `startDate` | 날짜 | 적용 시작일 |
| `targetWeightKg` | 숫자 1–999.99, 선택 | |
| `weeklyLossKg` | 숫자 −99.99–99.99, 선택 | 한 주에 줄일 체중. **늘리는 목표면 음수**, 유지면 0 |
| `kcal` | 정수 0–20000 | 하루 칼로리 목표 |
| `proteinG` | 정수 0–1000, 선택 | 하루 단백질 목표 |
| `sex` | `MALE` `FEMALE`, 선택 | |
| `heightCm` | 숫자 1–299.9, 선택 | 소수 첫째 자리까지 |
| `birthYear` | 정수 1900–2100, 선택 | |
| `activity` | `LOW` `NORMAL` `HIGH`, 선택 | 적음, 보통, 많음 |

칼로리만 직접 정하면 `startDate`와 `kcal`만 채우고 나머지는 비웁니다. 서버는 어떤 조합으로 비웠는지 따지지 않습니다.
