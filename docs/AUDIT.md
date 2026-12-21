# 공개 전 점검 기록

점검일 2026-12-22 · Windows x64 · 최초 Git 커밋 후보

## 공개 범위와 개인정보

Git 인덱스의 파일 전체와 프로젝트 루트의 로컬 산출물을 구분했습니다. 공개 후보 소스와 문서에서 실제 서비스 키, 인증 토큰, 개인 이메일, Windows 사용자명·프로필 절대 경로, 개인 전화번호나 사설망 IP를 발견하지 못했습니다. 정적 패턴 검사와 코드 검토 결과이며 임의의 인코딩, 이미지 속 문자, 모든 종류의 개인 식별 가능성까지 보증하지 않습니다.

| 항목 | 확인 결과와 조치 |
|---|---|
| 로컬 디버그 실행 파일 | 사용자 프로필 및 빌드 경로 문자열이 포함되어 있습니다. 실행 파일, 심볼, 빌드 디렉터리를 Git에서 제외했습니다. 릴리스 빌드도 게시 전 따로 검사하세요. |
| 빌드 로그와 생성 자료 | 작업 경로가 들어 있는 로그, 프롬프트 메모, 미리보기 캡처, 내보낸 장면, 자동 생성 파일은 제외했습니다. |
| 인증 | `ui/index.html`의 암호 입력란에서 받은 키를 목록 조회·생성 호출에 사용합니다. `src/ai.rs`, `src/models.rs`에서 HTTP 인증 헤더에 넣습니다. CLI 경로는 주요 API 키 환경변수 5개를 자식 프로세스 환경에서 제거합니다. CLI 로그인 정보 자체는 외부 도구가 관리합니다. |
| 로컬 데이터 | WebView2 프로필에 대화, 작업 기록, 참조 프레임, 미디어, 좌표, 화면 구성과 모델 선택이 남을 수 있습니다. 프로필은 Git 대상에 포함하지 않습니다. 내보낸 장면에는 원본 미디어 메타데이터와 코드가 포함될 수 있습니다. |
| 기본 이미지 | 두 PNG에 C2PA 생성 이력과 서명 기관의 공개 인증서 연락처, 생성 시각과 이미지 식별자가 있습니다. 일반 EXIF, GPS 및 PNG 텍스트 청크는 발견하지 못했습니다. 출처 메타데이터를 유지했습니다. |
| 위치 | 대구 날씨용 좌표는 명시적 도시 프리셋입니다. 실제 사용자 위치나 모니터 ID를 소스에 기록하지 않습니다. 날씨 사용 시 설정 좌표를 외부 서비스에 보냅니다. |
| 테스트 | `tests.cjs`의 인증 예시 문자열은 저장 여부를 검사하는 더미 값입니다. 모니터 예시는 실제 장치 ID 없이 크기와 상대 위치만 담습니다. |

## 하드코딩 점검

소스, 테스트, 구성, 빌드 스크립트의 고정 문자열·숫자·경로·서비스 종속값을 검색하고 운영 영향별로 분류했습니다. 아래는 유지보수에 영향을 주는 항목입니다. 라이브러리 자체의 내부 구현과 모든 색상·좌표 상수의 개별 값은 나열하지 않습니다. 이번 점검은 설정·역할을 문서화하며 앱의 동작을 변경하지 않습니다.

### 우선 검토할 값

| 위치 | 고정값과 영향 | 권장 사항 |
|---|---|---|
| `ui/auto.js` | 미디어 요청 모델이 `gpt-image-2.5-sunburst`, `gemini-nano-banana-3`, `gemini-omni-1.2-flash`로 고정됩니다. 대화 모델 선택과 별개입니다. 실제 제공 여부와 계정별 권한은 확인하지 않았습니다. | 사용자 지정 모델, 지원 여부 확인, 오류 안내 추가 |
| `src/ai.rs`, `src/models.rs`, `src/codex_image.rs` | Codex의 Windows x64 npm 폴더 구조를 먼저 찾고 `codex.exe`로 대체합니다. Claude는 `claude.exe`, Google은 `agy.exe`입니다. Codex 생성물 경로는 CODEX_HOME 또는 USERPROFILE을 따릅니다. | 설치 구조와 CPU 종류가 다르면 실행 파일 선택 기능 검토 |
| `src/ai.rs`, `src/models.rs`, `ui/picker.js` | 공급자 API 주소, Anthropic 버전 2023-06-01, Google 리비전 2026-05-20, 모델명 필터와 추론 수준 규칙이 고정됩니다. | 제공자별 변경 이력과 호환성을 정기적으로 점검하고 인증 정보를 보낼 호스트를 제한 |
| `ui/app.js`, `ui/scene.js`, `ui/extend.js`, `ui/thumbnails.js` | 대구 기본 좌표, UTC+9, 날씨 15분 주기 및 오류 시 캐시 기준 1시간이 고정됩니다. | 도시와 시간대 설정을 공통화 |
| `ui/app.js`, `src/resident.rs` | Windows 자동 시작 기본값이 켜져 있습니다. 현재 사용자 Run 레지스트리 키에 실행 경로와 트레이 옵션을 씁니다. | 첫 실행 시 명시적 선택 방식 검토 |
| `src/desktop.rs`, `src/hit.rs` | Explorer 내부 창 이름과 메시지 번호, 전체 화면 판정, 입력 처리 간격에 의존합니다. | Windows 버전별 실제 데스크톱 테스트 유지 |

### 설계상 고정된 값

| 위치 | 항목 |
|---|---|
| `src/main.rs`, `src/layout.rs`, `src/audio.rs` | 33ms 프레임 주기, 모니터 정렬 및 외접 영역 계산, 4096점 FFT와 25Hz~18kHz의 32대역. 운영 화면 크기는 Windows에서 읽습니다. |
| `ui/quality.js`, `ui/auto.js`, `ui/studio.js`, `ui/production.js`, `ui/layers.js` | 단계별 검수 최대 3회, 미리보기 제한 시간, 합성 순서, 참고 이미지 합계 16MiB, 첨부 영상 추출 시점과 AI 지시문. |
| `src/codex_image.rs`, `src/ai.rs` | Codex 이미지 결과 48MiB, 일부 모델 ID 180바이트, 설계 300000바이트, Codex 이미지 지시 36000바이트, API 미디어 지시 16000바이트 등 호출별 제한. |
| `ui/geometry.js`, `ui/overview.js`, `ui/extend.js`, `ui/wall.js` | 표시 모드 이름, 미리보기 기준 크기, 화면 연결 방향과 좌표 변환, 영상 동기화 오차 기준. |
| `ui/pack.js`, `ui/projects.js`, `ui/sets.js`, `ui/scene.js` | 공유 형식 SYNWALL1~3, 헤더 16MiB, 브라우저 저장소 이름과 버전. 변경 시 기존 자료를 이관해야 합니다. |
| `ui/ambient.js`, `ui/thumbnails.js`, `ui/style.css`, `ui/index.html`, `ui/wall.html` | 대표색 추출, 카드 해상도, 전환 속도, 글자·창 크기, CSP와 UI 문구. |
| `ui/river.js`, `ui/spring.js`, `ui/music.js`, `ui/gl.js`, `ui/scene.js` | 내장 샘플의 색, 궤적, 시간, 셰이더와 미디어 파일명. |
| `tauri.conf.json`, `Cargo.toml`, `Cargo.lock`, `build.rs` | 앱 식별자, 시작 창, 이벤트 권한, 플랫폼 기능과 종속성 버전. |
| `tests.cjs`, `scripts/` | 테스트용 3대 화면 배치, 임시 응답, 검사 패턴 및 의존성 조사 대상 Windows x64. |

## 다시 검사하기

1. `git status --short`와 `git diff --cached --stat`으로 새 파일과 제외 대상을 확인합니다.
2. `node scripts/check-public.cjs`로 Git 인덱스의 내용을 점검합니다. 결과는 종류와 파일 위치만 표시합니다. Git 과거 이력, 사용자 프로필, 무시한 빌드 캐시 및 원격 서비스는 이 스크립트의 검사 대상이 아닙니다.
3. `cargo fetch --locked` 후 `node scripts/dependencies.cjs`로 [의존성 목록](DEPENDENCIES.md)을 갱신합니다. 실행 파일 배포 전에는 [제3자 고지](../THIRD_PARTY_NOTICES.md)를 확인하세요.
4. Git 커밋의 작성자·커미터 이메일 및 원격 저장소 주소를 별도로 검토합니다. 공개된 인증 정보를 발견하면 파일 수정에 앞서 해당 인증 정보를 폐기하고 교체하세요.
