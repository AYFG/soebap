# 쇠밥 앱

루틴, 세트 기록, 휴식 타이머, 유산소, 지난 기록까지 됩니다. 서버 없이 동작하고 기록은 휴대폰의 SQLite에만 있습니다.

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
| `npm test` | 계산과 운동 흐름 테스트. 계산은 저장소의 [공통 테스트 데이터](../../fixtures/README.md)로 검사 |
| `npm run db:generate` | `src/shared/db/schema.ts`를 고친 뒤 마이그레이션 만들기 |
| `npm run prebuild` | `android/` 만들기. 저장소에는 올리지 않음 |
| `npm run android` | 개발용 빌드와 실행 |

## APK

```sh
npm run prebuild
cd android
./gradlew :app:assembleDebug     # 개발용. Metro가 켜져 있어야 실행됨
./gradlew :app:assembleRelease   # JS를 담아 혼자 실행됨. 지금은 디버그 키로 서명
```

결과는 `android/app/build/outputs/apk/`에 생깁니다.

Windows에서 경로가 260자를 넘어 `ninja: error: mkdir(...)`로 실패하면 저장소를 짧은 경로에 둡니다. 릴리스 빌드는 폴더 이름이 더 길어서, 그래도 실패하면 `android/app/build.gradle`의 `externalNativeBuild.cmake.buildStagingDirectory`를 짧은 경로로 바꿉니다.
