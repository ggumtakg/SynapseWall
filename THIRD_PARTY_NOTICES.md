# 제3자 소프트웨어와 콘텐츠

## 이 저장소의 범위

이 저장소는 SynapseWall의 소스와 내장 장면을 제공합니다. Rust 라이브러리는 `Cargo.lock`으로 버전을 지정하며 라이브러리 소스나 Windows 실행 파일을 저장소에 포함하지 않습니다. 제3자 소프트웨어와 데이터에는 각 권리자의 조건이 적용됩니다.

[Windows 의존성 목록](docs/DEPENDENCIES.md)에서 패키지별 버전, 선언된 라이선스 및 원본 패키지 링크를 확인할 수 있습니다. 빌드 도구와 절차적 매크로도 포함됩니다. 이 목록은 실행 파일의 고지문 묶음을 대신하지 않습니다.

| 범위 | 패키지 | 선언된 조건 |
|---|---|---|
| 앱과 빌드 | tauri, tauri-build | Apache-2.0 또는 MIT |
| Windows 연동 | windows, windows-sys | MIT 또는 Apache-2.0 |
| 직렬화와 변환 | serde, serde_json, base64 | MIT 또는 Apache-2.0 |
| HTTP와 임시 파일 | reqwest, tempfile | MIT 또는 Apache-2.0 |
| 비동기 실행 | tokio | MIT |

## 실행 파일을 배포하는 경우

1. 배포할 대상과 기능 구성으로 다시 빌드하고 실제 포함한 라이브러리와 네이티브 구성요소를 대조합니다. `OR`는 허용된 조건 중 하나를 선택하고, `AND`는 해당 조건을 함께 검토합니다. 잠금 파일을 변경하면 `node scripts/dependencies.cjs`로 목록을 갱신합니다.
2. 배포물에 적용되는 [MIT](https://opensource.org/license/mit), [BSD-3-Clause](https://opensource.org/license/bsd-3-clause), ISC, Unicode 등의 저작권·허가·면책 문구를 원문으로 동봉합니다. [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) 적용 시 라이선스 사본과 해당되는 NOTICE, 변경 표시를 포함합니다. 특히 aws-lc-sys 내부의 타사 고지도 확인합니다.
3. 아래 [MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/) 구성요소가 실행 파일에 포함되면 수령인에게 해당 버전의 소스 입수 방법을 고지합니다. 수정한 MPL 파일이 있으면 수정된 소스를 해당 조건으로 제공합니다. 아래 링크는 수정하지 않은 원본에만 해당합니다. 자세한 내용은 [Mozilla FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/)를 참고하세요.
4. WebView2 런타임과 외부 AI CLI는 별도 설치를 전제합니다. 이를 직접 묶어 배포하려면 각 배포 조건을 별도로 검토하세요.

| MPL 구성요소 | 원본 소스 |
|---|---|
| cssparser 0.38.0 | [다운로드](https://crates.io/api/v1/crates/cssparser/0.38.0/download) |
| cssparser-macros 0.7.1 | [다운로드](https://crates.io/api/v1/crates/cssparser-macros/0.7.1/download) |
| dtoa-short 0.3.5 | [다운로드](https://crates.io/api/v1/crates/dtoa-short/0.3.5/download) |
| option-ext 0.2.0 | [다운로드](https://crates.io/api/v1/crates/option-ext/0.2.0/download) |
| selectors 0.41.0 | [다운로드](https://crates.io/api/v1/crates/selectors/0.41.0/download) |

## 날씨와 이미지

- 날씨 데이터 © [Open-Meteo](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 기온, 날씨 코드, 일출·일몰 등을 장면의 색상과 효과로 변환합니다. 좌표를 지정하고 날씨를 활성화한 경우에만 요청합니다. [데이터 표시 지침](https://open-meteo.com/en/licence)에 따라 데이터를 표시하는 곳에 출처 링크를 함께 두세요. 무료 API의 [이용 조건](https://open-meteo.com/en/terms)은 데이터의 라이선스와 별개이며 비상업적 용도로 제한됩니다.
- `ui/Daegu-spring.png`와 `ui/balloon.png`는 ChatGPT 이미지 생성으로 제작된 예제입니다. 생성 이력 메타데이터를 유지했습니다. [OpenAI 이용약관](https://openai.com/policies/terms-of-use/)과 해당하는 제3자의 권리를 확인하세요. 이 예제 이미지 및 `icons/icon.ico`는 프로젝트 코드에 대한 라이선스 부여 범위에서 제외합니다.
- 사용자가 추가한 사진, 영상, 생성물은 사용자별로 권리가 다릅니다. 배경을 공유할 때 포함된 원본 미디어의 재배포 권한을 확인하세요.
