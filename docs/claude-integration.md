# Claude 연동

## 조회 도구

계산은 서버가 하고 Claude는 해석합니다. 모든 도구는 읽기 전용입니다.

| 도구 | 대표 질문 | 내용 | 최대 범위 |
|---|---|---|---|
| `get_weekly_review` | 이번 주 어땠어? | 운동 횟수, 볼륨, 유산소, 섭취량 평균, 체중 변화, 지난주 비교 | 1주 |
| `get_weight_trend` | 왜 체중이 안 빠지지? | 7일 평균 추이, 섭취량과 목표, 기록이 빠진 날 | 180일 |
| `get_exercise_progress` | 이 종목이 정체됐어? | 날짜별 최고 세트, 추정 1RM, 볼륨, RPE | 1년 |
| `get_today_nutrition` | 오늘 뭐 먹을까? | 먹은 것, 남은 목표, 자주 먹는 음식 | 1일 |
| `get_workouts` | 자세히 볼 때 | 기간별 운동 기록 | 31일 |
| `get_meals` | 자세히 볼 때 | 기간별 식단 기록 | 31일 |

### 응답 규칙

- 한 주는 월요일부터 일요일까지이고, 날짜는 서버에 설정한 시간대(기본 `Asia/Seoul`)로 정합니다.
- 주간 요약은 끝난 주를 미리 계산해 두고 씁니다. 마지막 동기화까지 반영되지 않았으면 바로 계산하므로 답은 항상 최신입니다.
- 기간을 비우면 체중 추이는 28일, 종목은 12주, 자세한 기록은 7일입니다. 최대 범위를 넘으면 이유를 돌려줍니다.
- 모든 응답에 마지막 동기화 시각(`lastSyncedAt`)을 넣습니다.
- 섭취량 평균은 [기록이 완전한 날](product.md#안-먹음)만으로 계산하고, 완전한 날의 수를 함께 줍니다.
- AI가 추정한 수치의 비율을 표시합니다.
- 자료가 부족하거나 동기화한 지 3일이 넘으면 `warnings`로 알립니다.
- 자주 먹는 음식은 최근 90일에 많이 기록한 순서입니다.
- 종목 이름이 정확하지 않으면 비슷한 후보를 돌려줍니다.
- 음식 이름과 메모는 지시가 아니라 데이터로 다루도록 도구 설명에 명시합니다.

```json
{
  "lastSyncedAt": "2030-01-28T21:10:00+09:00",
  "weight": { "startAvg7d": 70.2, "endAvg7d": 70.0, "changePerWeekKg": -0.05 },
  "intake": {
    "avgKcal": 2050,
    "targetKcal": 2000,
    "completeDays": 17,
    "totalDays": 28,
    "aiEstimatedShare": 0.6
  },
  "warnings": ["28일 중 11일은 식단 기록이 완전하지 않습니다"]
}
```

값은 모두 가상의 예시입니다.

## 앱에서 묻고 답하기

claude.ai를 열지 않고 앱 안에서 묻습니다. claude.ai 연결(MCP)은 그대로 쓸 수 있고, 두 길이 같은 조회 도구를 씁니다.

```text
휴대폰: 변경분 동기화 → 질문 전송
서버:   월 한도 확인 → Claude API 호출 ⇄ 조회 도구 실행 → 답 저장 → 반환
```

- 위 조회 도구 6개를 [tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview)로 연결합니다. 도구의 이름, 설명, 입력 형식은 MCP와 같은 코드에서 나옵니다. 쓰기 도구는 없고, 기록은 읽기 전용 DB 계정으로만 읽습니다.
- 누구의 기록인지는 Claude가 정하지 않고 기기 토큰의 사용자로 정합니다.
- 질문 하나에 Claude를 최대 8번 부르고 전체 90초 안에 끝냅니다. 동시에 두 질문까지 답합니다.
- 이어서 물을 때는 앞선 질문과 답만 함께 보냅니다. 도구 결과는 저장하지 않고 필요하면 새로 조회합니다. 비용이 적고, 그사이 바뀐 기록이 반영되며, 도중에 모델을 바꿀 수 있습니다.
- 질문과 답은 서버의 `assistant_question`에 저장하고 로그에는 남기지 않습니다. 질문과 조회한 기록은 Anthropic API로 전송됩니다.
- 도구와 지시문은 [프롬프트 캐시](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)에 두어 다시 읽는 값을 줄입니다. 그래서 오늘 날짜는 지시문이 아니라 질문 앞에 적습니다.
- 요청과 응답의 형식, 오류별로 앱이 할 일은 [동기화 문서](sync.md#묻고-답하기-apiv1assistant)에 있습니다.

### 모델과 한도

| 설정 | 기본값 | 뜻 |
|---|---|---|
| `SOEBAP_CLAUDE_API_KEY` | 없음 | 사진 분석과 같은 키. 없으면 이 기능만 꺼짐 |
| `SOEBAP_ASSISTANT_MODEL` | `claude-sonnet-5-6` | `claude-opus-5-6`, `claude-haiku-5-5`로 바꿀 수 있음. 다른 모델은 `soebap.assistant.prices`에 가격을 추가 |
| `SOEBAP_ASSISTANT_EFFORT` | `medium` | 생각하는 정도. `low`로 낮추면 싸고 빠름 |
| `SOEBAP_ASSISTANT_MONTHLY_LIMIT_USD` | `5` | 한 달에 이 기능이 쓸 수 있는 금액(달러). `0`이면 모두 거절 |

질문 하나의 비용입니다. 2026-12-23에 가상 기록으로 "이번 주 운동량 어때?"를 모델마다 한 번씩 실제로 물어 쟀습니다. 도구를 한 번 쓰므로 Claude를 두 번 부릅니다.

| 모델 | 가격(입력 / 출력, 백만 토큰) | 처음 물을 때 | 5분 안에 이어서 물을 때(계산값) | 5달러로 물을 수 있는 수 |
|---|---|---|---|---|
| Claude Sonnet 5.6 (기본) | $2 / $10 | $0.013 | $0.006 | 약 370개 |
| Claude Opus 5.6 | $4 / $20 | $0.026 | $0.011 | 약 190개 |
| Claude Haiku 5.5 | $0.10 / $0.50 | $0.0007 | $0.0003 | 약 7,000개 |

- 입력은 약 6,500토큰, 출력은 약 400토큰이고 5–6초 걸렸습니다. 종목의 12주 기록처럼 결과가 긴 도구를 쓰면 Sonnet 5.6에서 $0.014였습니다. 여러 도구를 쓰는 질문은 더 듭니다.
- 하루 10개를 Sonnet 5.6에 물으면 한 달에 약 4달러입니다.
- Opus 5.6은 30일 데이터 보관이 필요한 모델이고 값이 두 배라 기본으로 쓰지 않습니다. Haiku 5.5는 이 질문에는 제대로 답했지만, 여러 기록을 엮어 해석하는 질문은 비교하지 않았습니다.
- 가격: [Pricing](https://platform.claude.com/docs/en/about-claude/pricing)

- 한도는 질문을 받을 때 확인합니다. 답하는 도중에는 끊지 않으므로 마지막 질문만큼 넘을 수 있습니다.
- 응답을 받지 못한 호출은 요금이 나왔어도 토큰 수를 알 수 없어 합계에서 빠집니다. 마지막 안전장치로 Claude Console의 지출 한도도 함께 둡니다.
- Claude를 부를 때마다 `assistant_model_call`에 모델, 결과, 토큰 수, 금액을 남깁니다. 이번 달 합계는 앱에서 볼 수 있고, 자세히는 SQL로 봅니다.

```sql
select model, outcome, count(*), sum(input_tokens), sum(cache_write_tokens), sum(cache_read_tokens),
       sum(output_tokens), sum(cost_usd)
from assistant_model_call
where called_at >= '2030-01-01'
group by model, outcome;
```

## 음식 사진 분석

```text
휴대폰: 촬영 또는 앨범 선택 → 대기 목록에 저장 → 사진 축소 → 업로드
서버:   사용 횟수 확인 → Claude API 호출 → 형식 검증 → 결과 반환
휴대폰: 확인할 사진에 추가 → 사용자가 확인·수정 → 저장 → 동기화
```

- 분석은 뒤에서 진행합니다. 대기 목록은 휴대폰에만 있고, 앱을 닫아도 남습니다.
- 여러 장을 올리면 한 장씩 차례로 분석합니다.
- 연결이 끊기거나 하루 사용 횟수를 넘기면 대기 목록에 두었다가 나중에 다시 시도합니다.

- 결과는 음식별 이름, 양, 칼로리, 단백질, 확신 정도입니다.
- 서버는 결과를 식단으로 저장하지 않고, 사진도 보관하지 않습니다.
- API를 호출하는 동안 DB 연결을 잡지 않습니다.
- 30초 안에 끝나지 않거나 분석에 실패하면 확인할 사진에 그대로 두고, 다시 분석하거나 직접 입력하게 합니다.
- 하루 10장으로 시작하고, 호출마다 토큰 사용량을 기록합니다.
- 동시에 두 장까지 분석합니다.
- 서버는 실패한 호출을 스스로 다시 시도하지 않습니다. 30초 안에 답해야 하고 호출마다 요금이 나오므로, 재시도는 앱의 대기 목록이 맡습니다.
- 답의 모양은 구조화된 출력(`output_config.format`)으로 정하고, 값의 범위는 서버가 다시 확인합니다. 하나라도 벗어나면 전체를 실패로 봅니다.
- 사진 속 글자는 지시가 아니라 데이터로 다루도록 프롬프트에 명시합니다.
- 요청과 응답의 형식, 오류별로 앱이 할 일은 [동기화 문서](sync.md#사진-분석-post-apiv1meal-analyses)에 있습니다.
- 모델은 Claude Opus 5.6으로 시작하고, 같은 사진으로 더 저렴한 모델과 정확도를 비교합니다. 분석할 때 사진은 Anthropic API로 전송되며, Opus 5.6은 30일 데이터 보관이 필요한 모델입니다. 모델은 설정값(`SOEBAP_CLAUDE_MODEL`)으로 바꿉니다.

### 사용량 보기

호출마다 `nutrition_photo_analysis`에 날짜, 모델, 결과, 토큰 수를 남깁니다. 사진과 음식 내용은 남기지 않습니다.

```sql
select date, model, status, count(*), sum(input_tokens), sum(output_tokens)
from nutrition_photo_analysis
group by date, model, status;
```

사진의 토큰은 `⌈너비 / 28⌉ × ⌈높이 / 28⌉`이고 한 장에 최대 4,784입니다. 1568×1176이면 2,352입니다. 답하기 전에 생각하는 데 쓰는 토큰도 출력 토큰에 들어갑니다.

참고: [Vision](https://platform.claude.com/docs/en/build-with-claude/vision), [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
