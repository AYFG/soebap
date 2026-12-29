# 쇠밥 앱

운동, 유산소, 식단, 체중과 목표를 기록하고 성장을 봅니다. 서버 없이 동작하고 원본은 휴대폰의 SQLite에 있습니다. 설정에서 [내 서버](../server/README.md)에 연결하면 사본을 올리고, 휴대폰을 바꿀 때 가져옵니다. 서버에 Claude API 키가 있으면 음식 사진도 분석하고, 없으면 사진을 보고 직접 적습니다.

## 준비

- Node.js 24 이상, JDK 17, Android SDK
- `ANDROID_HOME`은 Android SDK, `JAVA_HOME`은 JDK 17을 가리키게 합니다.

```sh
npm install
```

## 명령

| 명령 | 하는 일 |
|---|---|
| `npm run typecheck` | 타입 검사 |
| `npm run lint` | ESLint |
| `npm run fsd` | Steiger로 레이어 규칙 검사 |
| `npm test` | 계산, 기록 흐름, 서버 동기화 테스트. 계산은 저장소의 [공통 테스트 데이터](../../fixtures/README.md)로 검사 |
| `npm run test:live -- <서버 jar>` | 동기화 코드를 이 컴퓨터에 띄운 진짜 서버에 붙여 시험. 약 1분 |
| `npm run db:generate` | `src/shared/db/schema.ts`를 고친 뒤 마이그레이션 만들기 |
| `npm run api:generate` | [openapi.json](../../docs/openapi.json)이 바뀐 뒤 서버 API의 타입 만들기 |
| `npm run prebuild` | `android/` 만들기. 저장소에는 올리지 않음 |
| `npm run android` | 개발용 빌드와 실행 |

## 서버 연결

서버의 연결 화면이 만든 QR(`soebap://pair?url=…&code=…`)을 설정 → 서버 연결에서 찍습니다. 배포용 빌드는 `https` 주소만 받습니다. `http`는 개발용 빌드에서만 되고, 에뮬레이터에서 이 PC의 서버는 `http://10.0.2.2:<포트>`입니다.

### 진짜 서버와 시험

서버 폴더에서 `./gradlew bootJar`로 만든 jar를 적으면 빈 MariaDB와 서버를 띄워 시험하고 모두 치웁니다. Docker가 켜져 있어야 하고, 서버는 Java 21로 실행합니다. `java`가 다른 버전이면 `SOEBAP_JAVA`에 Java 21의 실행 파일을 적습니다.

```sh
npm run test:live -- ../server/build/libs/soebap-server-0.1.0.jar
```

## APK

```sh
npm run prebuild
cd android
./gradlew :app:assembleDebug     # 개발용. Metro가 켜져 있어야 실행됨
./gradlew :app:assembleRelease   # JS를 담아 혼자 실행됨. 지금은 디버그 키로 서명
```

결과는 `android/app/build/outputs/apk/`에 생깁니다.

푸시하면 GitHub Actions의 `APK` 검사가 네이티브 테스트를 돌리고 arm64용 릴리스 APK가 만들어지는지 봅니다. 만든 APK는 보관하지 않습니다.

Windows에서 경로가 260자를 넘어 `ninja: error: mkdir(...)`로 실패하면 저장소를 짧은 경로에 둡니다. 릴리스 빌드는 폴더 이름이 더 길어서, 그래도 실패하면 `android/app/build.gradle`의 `externalNativeBuild.cmake.buildStagingDirectory`를 짧은 경로로 바꿉니다.

## 화면 시험

[Maestro](https://maestro.mobile.dev)로 에뮬레이터에서 운동 한 번, 끝낸 세트 고치기, 식단 입력 한 번을 실제로 눌러 봅니다. 릴리스 APK를 설치한 에뮬레이터에서 실행하고, 세 시험에 약 4분 걸립니다. 화면의 글자로 찾으므로 문구를 바꾸면 `.maestro/`도 고칩니다. GitHub Actions에서는 돌리지 않습니다.

```sh
maestro test --device emulator-5554 .maestro
```

시험은 앱의 데이터를 지우고 시작합니다. 기록이 있는 휴대폰에서 돌리지 않게 `--device`로 에뮬레이터를 적습니다.

## 휴식 알림 테스트

예약과 취소는 `npm test`가, 울리는 순간의 소리 모드별 동작은 네이티브 테스트가 검사합니다. 네이티브 테스트는 `npm run prebuild`를 한 뒤 휴대폰 없이 실행합니다.

```sh
cd android
./gradlew :rest-alert:testDebugUnitTest
```

## 소리

`modules/rest-alert`의 휴식 소리(`rest_end.wav`, `rest_warning.wav`)는 코드로 합성해 만들었습니다. 녹음이나 외부 음원은 쓰지 않았습니다.
