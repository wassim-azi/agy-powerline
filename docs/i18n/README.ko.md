<div align="center">

# agy-powerline

[English](../../README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [Français](README.fr.md) | [Español](README.es.md) | **한국어** | [Deutsch](README.de.md)

[![Version](https://img.shields.io/npm/v/agy-powerline.svg)](https://www.npmjs.com/package/agy-powerline)
[![Downloads](https://img.shields.io/npm/d18m/agy-powerline.svg?cacheSeconds=86400)](https://www.npmjs.com/package/agy-powerline)
[![CI](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml/badge.svg)](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml)
[![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#개인정보-및-보안)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> 이 문서는 영어 원본 [README](../../README.md)의 번역이며, 원본보다 오래된 내용일 수 있습니다. 내용이 다를 경우 영어 원본이 우선합니다. 상세 문서([`docs/`](../))는 영어로만 제공됩니다.

**Google Antigravity CLI를 위한 빠르고 자유롭게 설정 가능한 agy 상태바.**

<p align="center">
  <img src="../../assets/screenshots/hero-dark.png" alt="agy 프롬프트 아래에 dark-neon 테마로 표시된 agy-powerline의 3줄 Classic 바: 모델, 컨텍스트와 캐시 적중률, git 브랜치, 페이스 마커가 있는 Gemini 5h·7d 할당량, 비용, 세션 시간, RAM, 버전, 그리고 모두 소진되어 미터가 가득 차고 끝이 빨간색인 Anthropic 5h·7d 할당량" width="900">
</p>

<details>
<summary>라이트 테마 (light-sky)</summary>

<p align="center">
  <img src="../../assets/screenshots/hero-light.png" alt="밝은 창에 light-sky 테마로 표시된 같은 바" width="900">
</p>

</details>

사용 중인 모델, 페이스 마커와 소진 예측이 있는 Google Gemini(Helium, Hydrogen, Neon, Carbon) 및 Anthropic(Claude, Sonnet) 할당량, 컨텍스트 창, 토큰과 비용, 에이전트 상태, git 브랜치 등을 한눈에 확인하세요. 인터랙티브 에디터에서 위젯, 테마, 레이아웃과 바 전체 설정을 선택하세요. 명령 한 번으로 설치되며, 의존성은 없습니다.

</div>

## 왜 agy-powerline인가요?

| 기능                 | 제공 내용                                                                                                                                                                                                                       | 자세히 보기                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 페이스 표시와 예측   | 페이스 마커로 5시간 또는 7일 할당량이 리셋 전까지 유지되는지 확인하고, `forecast`로 현재 속도라면 언제 소진되는지도 표시                                                                                                        | [할당량 가이드](../guides/antigravity-quota.md) · [계산기](https://agy-powerline.com/quota-calculator/) |
| 다중 모델 할당량     | Google Gemini(Helium, Hydrogen, Neon, Carbon) 및 Anthropic(Claude, Sonnet)의 5시간/7일 할당량을 남은 양 또는 사용량으로 나란히 표시                                                                                             | [페이로드 레퍼런스](../payload.md#quota-buckets)                                                        |
| 컨텍스트, 토큰, 비용 | 컨텍스트 창 사용량(압축 한도 기준도 가능), 세션 토큰과 캐시 적중률, 오늘·7일·30일 토큰 사용량, 예상 비용을 예산 알림과 함께 표시                                                                                                | [위젯](../configuration.md#widgets) · [사용량과 비용](../guides/antigravity-usage-and-cost.md)          |
| 에이전트 상태        | 에이전트가 하는 일(승인을 기다리는 도구 포함), 서브에이전트와 백그라운드 작업, 대기 중인 메시지, 승인 모드, 샌드박스                                                                                                            | [페이로드 레퍼런스](../payload.md)                                                                      |
| 링크가 있는 git      | 브랜치, 변경 사항, ahead/behind, worktree, stash를 폴더·브랜치·커밋 페이지로 가는 클릭 가능한 링크, fish 스타일로 줄인 경로와 함께 표시                                                                                         | [위젯 옵션](../configuration.md#widget-options)                                                         |
| 테마 & 레이아웃      | `pills`, `lines`, `classic` 전반에서 WCAG AA 대비를 통과한 24개 테마(다크, 라이트, 색약 친화 포함), 그라데이션과 9가지 미터 스타일                                                                                              | [테마 갤러리](https://agy-powerline.com/themes/)                                                        |
| 에디터 & 설정        | `npx agy-powerline`은 마우스 지원, 실행 취소, 샘플 시나리오, 터미널 너비 미리보기, 읽기 전용 Usage 대시보드 탭, 바 전체 19가지 설정을 갖춘 분할 패널 실시간 미리보기 에디터를 엽니다. 브라우저에서도 같은 설정을 쓸 수 있습니다 | [설정](https://agy-powerline.com/settings/) · [웹 설정기](https://agy-powerline.com/configure/)         |
| 보안 & 개인정보      | 런타임 의존성 0, 네트워크 호출 없음, 텔레메트리 없음, `settings.json` 자동 백업                                                                                                                                                 | [보안](../../SECURITY.md)                                                                               |
| 크로스 플랫폼        | 내장 진단 도구(`doctor`)와 함께 Windows, macOS, Linux, WSL 지원                                                                                                                                                                 | [설치](../install.md) · [문제 해결](guides/troubleshooting.ko.md)                                       |

## 설치

[Node.js](https://nodejs.org/) 20 이상과 [Antigravity CLI](https://antigravity.google/docs/cli/overview)가 필요합니다. Windows, macOS, Linux, WSL에서 동작합니다([WSL 관련 참고](../install.md#wsl)).

```bash
npx agy-powerline             # 상태바를 설치하고 에디터 열기
agy                           # Antigravity 시작
```

터미널에서 `npx agy-powerline`을 실행하면 스크립트를 설치(또는 설정을 유지한 채 오래된 스크립트를 업데이트)하고, `settings.json`을 백업한 뒤 연결한 다음 실시간 미리보기 에디터를 엽니다. 이후 `agy`를 한 번 재시작하세요. 스크립트 자동 설치에는 `npx agy-powerline init --yes`를 사용하세요. 자세한 내용: [설치 동작 방식](../install.md).

<details>
<summary>스크린샷: 실제 agy 세션의 바 (Windows Terminal)</summary>

<p align="center">
  <img src="../../assets/screenshots/windows.png" alt="Windows Terminal의 agy 입력창 아래에 표시되는 agy-powerline: 위쪽에 짧은 대화, 아래쪽에 3행 Pills 바" width="850">
</p>

</details>

### agy 안에서 설치하기

agy-powerline은 6개의 스킬을 포함한 agy 플러그인이기도 합니다. 플러그인으로 추가한 뒤 `agy` 세션에서 설치 스킬을 실행하면, `init`과 `doctor`를 대신 실행해 줍니다:

```text
agy plugin install https://github.com/wassim-azi/agy-powerline
/agy-powerline-setup
```

이후 `agy`를 한 번 재시작하세요. 자세한 내용: [플러그인 설치 경로](../install.md#install-from-inside-agy-plugin).

#### 플러그인 스킬

`agy plugin install https://github.com/wassim-azi/agy-powerline`로 플러그인을 한 번 설치한 뒤, `agy` 세션에서 슬래시 명령(예: `/agy-powerline-setup`)이나 자연어로 각 스킬을 호출하세요:

| 스킬                                                                             | 목적                                                                                        | 사용할 때                                         | 요청 예시                                                                           |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [`agy-powerline-setup`](../../skills/agy-powerline-setup/SKILL.md)               | 상태표시줄 설치·업데이트 및 `settings.json` 연결                                            | 초기 설치, 업그레이드 또는 ASCII 모드 활성화      | `/agy-powerline-setup`, "agy-powerline을 상태표시줄로 설정해 줘."                   |
| [`agy-powerline-customize`](../../skills/agy-powerline-customize/SKILL.md)       | 테마, 프리셋, 레이아웃, 필 끝 모양, 그라데이션 변경 또는 설정 내보내기/가져오기             | 외관 변경, 위젯 전환 또는 설정 공유               | `/agy-powerline-customize`, "라이트 테마로 바꿔 줘.", "compact 프리셋을 적용해 줘." |
| [`agy-powerline-troubleshoot`](../../skills/agy-powerline-troubleshoot/SKILL.md) | 표시되지 않는 바, 잘못된 설정, Node/npm 오류, Nerd Font 글리프 및 OS/WSL 문제 진단·해결     | 바가 사라졌거나 네모로 깨지거나 오류가 발생할 때  | `/agy-powerline-troubleshoot`, "상태표시줄이 안 나와.", "설정을 고쳐 줘."           |
| [`agy-powerline-usage`](../../skills/agy-powerline-usage/SKILL.md)               | 오늘·7일·30일·90일 토큰 사용량, 캐시 적중률, 모델별 비중 및 추정 API 비용 요약              | 토큰 기록 및 추정 API 비용 분석(Node.js 22.13+)   | `/agy-powerline-usage`, "오늘 토큰을 얼마나 썼어?", "어떤 모델 비용이 가장 커?"     |
| [`agy-powerline-quota`](../../skills/agy-powerline-quota/SKILL.md)               | Gemini 및 서드파티 5시간·주간 할당량, 리셋, 페이스 마커, 소진 예측 및 할당량 위젯 확인·설정 | 실시간 잔여 할당량, 소진 예측 및 할당량 위젯 구성 | `/agy-powerline-quota`, "할당량이 얼마나 남았어?", "리셋까지 버틸 수 있을까?"       |
| [`agy-powerline-diagnostics`](../../skills/agy-powerline-diagnostics/SKILL.md)   | Node, 파일, 설정, `settings.json`, 런처 실행을 읽기 전용으로 종합 점검                      | 전체 설치 상태 점검 또는 진단 보고서 작성         | `/agy-powerline-diagnostics`, "상태 점검을 실행해 줘.", "진단 보고서를 만들어 줘."  |

또는 `agy` 세션에 이렇게 붙여넣으세요.

```text
Install the agy-powerline statusline. First run `npx agy-powerline render --demo`, show me its first line, and ask whether I see rounded shapes and icons or boxes, `?` or blanks. If I see boxes, add `--ascii` to the next command. Then run `npx agy-powerline init --yes` and tell me to restart agy.
```

`--yes`는 agy가 답할 수 없는 프롬프트를 건너뛰고, `settings.json`을 백업한 뒤 기존 `statusLine`을 교체합니다.

Nerd Font가 없는 터미널에서는 설치할 때 `npx agy-powerline init --yes --ascii`로 ASCII 모드를 켜거나, 나중에 `npx agy-powerline`에서 `i`로 `Settings`를 열어 켜세요.

<p align="center">
  <img src="../../assets/demo.gif" alt="agy-powerline 인터랙티브 에디터: cost를 입력해 세션 비용을 추가하고, 프리셋과 / 테마 필터링, Pills·Lines·Classic 레이아웃 실시간 미리보기, Settings의 미터 스타일, 7일부터 90일까지 전환하는 Usage 탭의 사용량 대시보드를 확인하는 모습" width="850">
</p>

## 커스터마이즈

`npx agy-powerline`을 실행하면 바의 실시간 미리보기가 있는 에디터가 열립니다. `←` `→`로 Widgets, Presets, Themes, Layout, Powerline, Settings, Usage 탭을 전환하고, `↑` `↓`로 이동, Enter로 선택, `q`로 저장하고 종료합니다. 각 화면의 키는 하단에 표시되며, 전체 목록은 [Configuration](../configuration.md#configurator-keys)에 있습니다.

브라우저를 선호하나요? [브라우저에서 바 만들기](https://agy-powerline.com/configure/)에서 실시간 미리보기로 구성한 뒤 다운로드하거나 가져올 수 있습니다. `npx agy-powerline export --link`로 바를 공유할 수 있습니다.

변경 사항은 실행 중인 `agy`의 다음 갱신 시점에 적용됩니다.

### 사용량 대시보드

`npx agy-powerline usage`(또는 에디터의 Usage 탭, `u`)는 로컬 agy 대화의 토큰 사용량과 예상 비용을 보여줍니다. 오늘, 7일, 30일, 모델별 사용량, 7·14·30·90일 단위 내역, 155일간의 활동 히트맵, 사용량 위젯에 설정한 예산을 확인할 수 있습니다. 명령은 설치된 agy에서 가져온 현재 5h·7d 할당량도 보여줍니다(`agy usage --json`, `--no-quota`로 생략). agy-powerline 자체는 어떤 연결도 열지 않습니다.

<p align="center">
  <img src="../../assets/screenshots/usage.png" alt="agy-powerline 사용량 대시보드: 토큰, 예상 비용, 캐시 적중률을 보여주는 Today, Last 7d, Last 30d 카드, Gemini와 타사 모델의 현재 5h·7d 할당량과 이번 주기 비용을 보여주는 Quotas 카드, 나란히 놓인 Models 카드와 90일 사용량 내역, 예산과 페이스를 보여주는 Highlights 카드 옆의 GitHub 스타일 활동 히트맵" width="850">
</p>

### 프리셋

프리셋에서 시작한 뒤 조정하세요:

| 프리셋    | 표시 내용                                                                                                         |
| --------- | ----------------------------------------------------------------------------------------------------------------- |
| `default` | 모델, 컨텍스트, git; 두 번째 행에 리셋 시간이 있는 5시간/7일 할당량                                               |
| `compact` | 한 줄: 짧은 모델명, 남은 양이 가장 적은 할당량, 컨텍스트 %, git                                                   |
| `minimal` | 한 줄: 짧은 모델명과 git; 컨텍스트 %와 할당량은 임계값에 도달할 때만 표시                                         |
| `agent`   | 에이전트 상태, 서브에이전트, 제목, 모드, 샌드박스; 모델, 컨텍스트 %, 아티팩트(산출물), 남은 양이 가장 적은 할당량 |
| `git`     | 프로젝트, 브랜치, 워크트리, 스태시; 파일 수, 변경 줄 수, 커밋                                                     |
| `tokens`  | 컨텍스트 토큰, 세션 토큰 입/출력, 캐시 적중; 오늘 및 최근 7일간 토큰                                              |
| `quotas`  | 요금제(플랜)와 모델; 5시간/7일 할당량 나란히; 아래에 서드파티                                                     |
| `full`    | 전부: 세션, 프로젝트, git; 컨텍스트, 토큰, 캐시; 양쪽 할당량                                                      |

[바로 쓸 수 있는 설정](../guides/statusline-configs.md)에서 시작할 수도 있습니다. 자주 쓰는 작업 방식에 맞춘 완성된 바 8가지이며, 각각 웹 설정기에서 여는 링크와 한 줄 가져오기 명령이 있습니다.

### 테마

| 터미널 배경 | 테마                                                                                                                                                                                                                                                                                           |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 다크        | `dark-aurora` (기본값), `dark-ocean`, `dark-ember`, `dark-forest`, `dark-neon`, `dark-mono`, `dark-dracula`, `dark-onyx`, `dark-tokyo-night`, `dark-catppuccin-macchiato`, `dark-catppuccin-frappe`, `dark-catppuccin-mocha`, `dark-nord`, `dark-rose-pine`, `dark-gruvbox`, `dark-everforest` |
| 라이트      | `light-paper`, `light-sky`, `light-sunset`, `light-cream`, `light-gruvbox`, `light-tokyo-night`                                                                                                                                                                                                |
| 색약 친화   | `colorblind-dark`, `colorblind-light`                                                                                                                                                                                                                                                          |
| 직접 지정   | `custom` ([방법](../configuration.md#custom-theme))                                                                                                                                                                                                                                            |

모든 테마는 [테마 갤러리](https://agy-powerline.com/themes/) 또는 `npx agy-powerline theme --gallery`에서 미리 볼 수 있습니다. 각 행에 걸쳐 색이 이어지는 그라데이션을 넣으려면 `npx agy-powerline gradient <name>`을 사용하세요. `aurora`, `sunset`, `ocean`, `forest`, `neon`, `candy`, `rainbow`, `mono` 또는 직접 지정한 색을 쓸 수 있습니다([방법](../configuration.md#gradients)).

### 레이아웃

**Pills** (기본값): 파워라인 스타일 캡슐. 둥근(round), 각진(angled), 기울어진(slanted), 평평한(flat) 모양을 고를 수 있고, 행 사이에 빈 줄을 넣을 수도 있습니다.

<p align="center">
  <img src="../../assets/screenshots/pills-dark.png" alt="dark-aurora 테마의 agy-powerline Pills 레이아웃: 모델, 컨텍스트와 캐시 적중률, git 브랜치; 페이스 마커와 리셋 시간이 있는 Gemini 5시간 할당량, 오늘 비용, 세션 시간, Anthropic(Claude/Sonnet) 5시간 할당량; Gemini 7일 할당량과 리셋 시간, RAM, 버전, Anthropic(Claude/Sonnet) 7일 할당량" width="850">
</p>

<details>
<summary>라이트 터미널에서</summary>

<p align="center">
  <img src="../../assets/screenshots/pills-light.png" alt="라이트 터미널에서 light-paper 테마의 agy-powerline Pills 레이아웃" width="850">
</p>

</details>

**Lines**: 같은 정보를 단순한 색 텍스트로 표시합니다.

<p align="center">
  <img src="../../assets/screenshots/lines-dark.png" alt="다크 터미널에서 dark-aurora 테마의 agy-powerline Lines 레이아웃" width="850">
</p>

<details>
<summary>라이트 터미널에서</summary>

<p align="center">
  <img src="../../assets/screenshots/lines-light.png" alt="라이트 터미널에서 light-paper 테마의 agy-powerline Lines 레이아웃" width="850">
</p>

</details>

**Classic**: `|` 구분자와 `███░│░░░░░` 같은 블록 미터가 있는 단순 색 텍스트입니다.

<p align="center">
  <img src="../../assets/screenshots/classic-dark.png" alt="다크 터미널에서 dark-aurora 테마의 agy-powerline Classic 레이아웃, ramp 스타일 미터 포함" width="850">
</p>

<details>
<summary>라이트 터미널에서</summary>

<p align="center">
  <img src="../../assets/screenshots/classic-light.png" alt="라이트 터미널에서 light-paper 테마의 agy-powerline Classic 레이아웃" width="850">
</p>

</details>

### 상태바 언어

바 자체의 텍스트(`리셋`, `남음`, `컨텍스트`, `서브에이전트` 등의 레이블)를 한국어로 표시할 수 있습니다:

```sh
npx agy-powerline init --language ko
```

또는 `statusline.config.json`에 `"language": "ko"`를 설정하세요(인터랙티브 에디터에서 `i`로 `Settings` 열기). 모델명, 브랜치 등 agy가 전달하는 값은 그대로 표시되며, `2h 47m` 같은 시간 단위는 폭을 줄이기 위해 영문 약어를 유지합니다. CLI 출력과 인터랙티브 에디터 화면은 영어로 유지됩니다. 자세한 내용은 [언어 설정 문서](../configuration.md#language)를 참고하세요.

## 위젯

| 위젯                                                             | 표시 내용                                                                                          |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `model`                                                          | 사용 중인 모델                                                                                     |
| `clock`                                                          | 현재 현지 시각(12/24시간 형식은 `clock`에서 설정)                                                  |
| `fiveHourBar`, `weeklyBar`                                       | 남은 5시간/7일 할당량을 미터로 표시, [페이스 마커](../configuration.md#quota-pace-marker) 포함     |
| `fiveHourPct`, `weeklyPct`                                       | 남은 5시간/7일 할당량을 백분율로 표시                                                              |
| `fiveHourReset`, `weeklyReset`                                   | 할당량이 리셋되기까지 남은 시간 또는 리셋 시각                                                     |
| `quota`                                                          | 가장 먼저 소진될 가능성이 높은 할당량과 리셋 시각                                                  |
| `thirdPartyFiveHour`, `thirdPartyWeekly`                         | 서드파티 모델 할당량                                                                               |
| `context`, `contextPct`, `contextTokens`                         | 사용 중인 컨텍스트 창: 미터, 백분율 또는 토큰 수                                                   |
| `git`                                                            | 브랜치, 커밋되지 않은 변경, ahead/behind                                                           |
| `gitChanges`, `gitFiles`, `gitSha`, `gitStash`, `gitWorktree`    | 추가/삭제된 줄, 스테이지/수정/추적 안 됨/충돌 파일 수, 커밋 ID, 스태시, 연결된 워크트리            |
| `project`, `cwd`                                                 | 프로젝트 폴더, 현재 폴더                                                                           |
| `agent`, `agentState`, `plan`, `sandbox`, `artifacts`, `version` | 활성 에이전트, 에이전트 상태(확인 플래그 포함), 요금제(플랜), 샌드박스, 아티팩트(산출물), CLI 버전 |
| `tasks`, `queue`                                                 | 실행 중인 서브에이전트, 백그라운드 작업, 대기 중인 메시지                                          |
| `mode`                                                           | 승인 모드(예: accept-edits)와 Vim 모드                                                             |
| `title`                                                          | 대화 제목                                                                                          |
| `sessionId`                                                      | 현재 세션 ID(기본 앞 8자리, `"full": true`로 전체 ID 표시)                                         |
| `sessionTime`                                                    | 활성 대화가 시작된 이후 경과 시간                                                                  |
| `totalTokens`, `cost`, `cacheHit`, `cacheRead`, `cacheCreate`    | 세션 토큰, 예상 비용(USD), 프롬프트 캐시 사용량                                                    |
| `tokensToday`, `tokensWeek`, `tokensCycle`, `tokensMonth`        | 오늘, 최근 7일 이동 기간, 활성 할당량 주기 및 최근 30일간 사용한 토큰(Node 22.13+)                 |
| `costToday`, `costWeek`, `costCycle`, `costMonth`                | 오늘, 최근 7일 이동 기간, 활성 할당량 주기 및 최근 30일간의 예상 비용(USD, Node 22.13+)            |
| `ram`                                                            | 시스템 메모리 사용량                                                                               |
| `os`                                                             | agy가 동작하는 시스템: Windows, macOS, Linux 또는 WSL                                              |
| `host`                                                           | OS의 현재 사용자와 짧은 호스트명(`alex@devbox`)                                                    |
| `customText`, `env`, `exec`                                      | 직접 입력한 텍스트, 환경 변수 또는 [셸 명령](../configuration.md#shell-command-widget-exec)의 출력 |

표시할 내용이 없는 위젯은 스스로 숨습니다. 위젯은 색, 이름, 아이콘을 바꾸고 레이블을 없애거나 자체 알림 임계값을 지정할 수 있습니다. [Configuration](../configuration.md)을 참고하세요.

## 명령

| 명령                                               | 하는 일                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------ |
| `npx agy-powerline`                                | 설치(필요 시), 스크립트 업데이트 및 에디터 열기                                |
| `npx agy-powerline init [--yes]`                   | 상태바 설치 또는 업데이트(`--preset`, `--yes` 등 지원)                         |
| `npx agy-powerline preset <name>`                  | 프리셋 적용(`--list`로 목록 확인)                                              |
| `npx agy-powerline theme <name>`                   | 테마 전환(`--list`, `--gallery`)                                               |
| `npx agy-powerline gradient <name>`                | 각 행을 그라데이션으로 색칠(`--list`, `off`)                                   |
| `npx agy-powerline layout <pills\|lines\|classic>` | 레이아웃 전환                                                                  |
| `npx agy-powerline caps <style>`                   | 캡슐 모양 전환: `round`, `angled`, `slanted`, `flat`                           |
| `npx agy-powerline export [file\|--link]`          | 구성을 파일로 저장하거나 공유 링크 생성(`--link`)                              |
| `npx agy-powerline import <file\|link>`            | 변경 내용을 보여준 뒤 파일 또는 공유 링크에서 구성 불러오기(`--merge`)         |
| `npx agy-powerline usage [7d\|14d\|30d\|90d]`      | 로컬 토큰·예상 비용 대시보드(오늘, 7일, 30일, 모델별, 내역, 히트맵, 예산) 표시 |
| `npx agy-powerline doctor`                         | 설치 상태 확인과 문제 설명                                                     |
| `npx agy-powerline report`                         | 개인정보를 포함하지 않는 버그 리포트 작성                                      |
| `npx agy-powerline uninstall [--delete]`           | agy에서 제거(`--delete`는 파일도 삭제)                                         |
| `npx agy-powerline render --demo`                  | 샘플 데이터로 바 출력                                                          |

모든 명령은 `--help`로 옵션을 확인할 수 있습니다. Node.js 프로그래밍 연동과 JSON 스키마(`require("agy-powerline")`)는 [Programmatic API](../api.md)를 참고하세요.

## MCP 서버

Model Context Protocol(MCP)을 통해 상태바 구성, 위젯·테마 목록, 로컬 사용 내역, 프로세스를 실행하지 않는 진단 정보에 읽기 전용으로 접근하려면 선택 사항인 stdio 서버 패키지 [`agy-powerline-mcp`](../../mcp/README.md)를 사용할 수 있습니다. agy에 추가하는 방법은 [How to add an MCP server to Antigravity CLI](../guides/antigravity-cli-mcp-servers.md)에서 단계별로 안내합니다. 공식 MCP Registry에는 `io.github.wassim-azi/agy-powerline-mcp`로 등록되어 있으며 [Glama](https://glama.ai/mcp/servers/wassim-azi/agy-powerline)에서도 확인할 수 있습니다.

## 업데이트

```bash
npx agy-powerline init --yes   # 새 버전의 스크립트 설치
npx agy-powerline doctor       # 모든 것이 최신인지 확인
```

설정은 유지됩니다. 이후 `agy`를 재시작하세요.

## 문제 해결

먼저 `npx agy-powerline doctor`를 실행하세요. 설치를 점검하고 해결 방법을 알려줍니다. 일반적인 문제와 버그 신고 방법: [문제 해결](guides/troubleshooting.ko.md).

## 개인정보 및 보안

- **네트워크 요청 없음, 텔레메트리 없음.** 모든 정보는 agy가 바에 넘겨주는 데이터, `.git`, OS에서 옵니다. 외부 링크는 인터랙티브 에디터의 `g` 하나뿐이며, 브라우저에서 GitHub 페이지를 엽니다. CI 테스트가 변경마다 상태바가 네트워크 모듈을 불러오지 않고, 네트워크 함수를 쓰지 않으며, git을 `protocol.allow=never`로만 실행하는지 확인합니다.
- **설정은 안전합니다.** `init`과 `uninstall`은 `settings.json`을 백업하고, 해석할 수 없는 파일은 편집하지 않습니다.
- **직접 추가하지 않는 한 아무것도 실행되지 않습니다.** ahead/behind 개수와 git 위젯의 파일/줄 수를 세는 짧은 `git` 호출 외에, 바가 실행하는 명령은 직접 설정한 `exec` 위젯뿐입니다.
- **런타임 의존성 0**, CI에서 [npm provenance](https://docs.npmjs.com/generating-provenance-statements)와 함께 게시됩니다.

자세한 내용: [SECURITY.md](../../SECURITY.md).

## 기여

기여를 환영합니다. [CONTRIBUTING.md](../../.github/CONTRIBUTING.md)(설정, 아키텍처, 위젯/테마 추가)와 [Code of Conduct](../../.github/CODE_OF_CONDUCT.md)부터 읽어보세요. 풀 리퀘스트는 `main` 브랜치로 보내주세요. 버그는 [GitHub issues](https://github.com/wassim-azi/agy-powerline/issues)에, 아이디어와 피드백은 [Discussions](https://github.com/wassim-azi/agy-powerline/discussions)에 남겨주세요.

기여해 주신 모든 분들께 감사드립니다:

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yatharth2soni"><img src="https://avatars.githubusercontent.com/u/238868599?v=4&s=128" width="64" height="64" alt="Yatharth Soni"/><br /><sub><b>Yatharth&nbsp;Soni</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dannyward630"><img src="https://avatars.githubusercontent.com/u/71604164?v=4&s=128" width="64" height="64" alt="Danny Ward"/><br /><sub><b>Danny&nbsp;Ward</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yoreva-01"><img src="https://avatars.githubusercontent.com/u/195282707?v=4&s=128" width="64" height="64" alt="Yusuf Orçan"/><br /><sub><b>Yusuf&nbsp;Orçan</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yuefdev"><img src="https://avatars.githubusercontent.com/u/120668197?v=4&s=128" width="64" height="64" alt="Yusuf Efe"/><br /><sub><b>Yusuf&nbsp;Efe</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/hiyouwhatsapp"><img src="https://avatars.githubusercontent.com/u/89997383?v=4&s=128" width="64" height="64" alt="hiyouwhatsapp"/><br /><sub><b>hiyouwhatsapp</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dharamdan01"><img src="https://avatars.githubusercontent.com/u/188893946?v=4&s=128" width="64" height="64" alt="dharamdan01"/><br /><sub><b>dharamdan01</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Ashuge11"><img src="https://avatars.githubusercontent.com/u/210247942?v=4&s=128" width="64" height="64" alt="Ashvini Sundge"/><br /><sub><b>Ashvini&nbsp;Sundge</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://www.unkletayo.dev/"><img src="https://avatars.githubusercontent.com/u/48031746?v=4&s=128" width="64" height="64" alt="Adetayo Akinsanya"/><br /><sub><b>Adetayo&nbsp;Akinsanya</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/rahul05ranjan"><img src="https://avatars.githubusercontent.com/u/11793455?v=4&s=128" width="64" height="64" alt="Rahul"/><br /><sub><b>Rahul</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Logic769"><img src="https://avatars.githubusercontent.com/u/78853392?v=4&s=128" width="64" height="64" alt="Logic769"/><br /><sub><b>Logic769</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Cat441"><img src="https://avatars.githubusercontent.com/u/173510439?v=4&s=128" width="64" height="64" alt="Cat441"/><br /><sub><b>Cat441</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Echokovo"><img src="https://avatars.githubusercontent.com/u/147175121?v=4&s=128" width="64" height="64" alt="Echokovo"/><br /><sub><b>Echokovo</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/panda361"><img src="https://avatars.githubusercontent.com/u/35888512?v=4&s=128" width="64" height="64" alt="panda361"/><br /><sub><b>panda361</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/ezherulutas"><img src="https://avatars.githubusercontent.com/u/113838177?v=4&s=128" width="64" height="64" alt="ezherulutas"/><br /><sub><b>ezherulutas</b></sub></a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

agy-powerline이 유용했다면 ⭐를 눌러 주세요. 다른 agy 사용자가 찾는 데 도움이 됩니다.

## 커뮤니티

- [LINUX DO](https://linux.do) — 오픈소스 및 개발자 커뮤니티

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=wassim-azi/agy-powerline&type=Date)](https://star-history.com/#wassim-azi/agy-powerline&Date)

## 라이선스

[MIT](../../LICENSE) © Wassim AZI
