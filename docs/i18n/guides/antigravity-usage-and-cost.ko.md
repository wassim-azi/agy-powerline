# Antigravity 토큰 사용량과 비용 확인하기

Antigravity 사용량을 확인하려면 터미널에서 `npx agy-powerline usage`를 실행하세요. 오늘, 이번 주, 이번 할당량 주기, 30일 동안 쓴 토큰과 예상 비용을 모델별·날짜별로, 실시간 5시간·주간 할당량 한도와 나란히 보여 줍니다. 할당량 한도만 보려면 `agy usage`로 충분합니다.

Antigravity CLI(`agy`)는 모든 대화를 응답별 토큰 수, 모델과 함께 로컬에 기록합니다. `agy-powerline usage`는 이 로컬 합계를 (공개 API 정가 기준 예상 지출과 함께) 모으고, 설치된 `agy`에 실시간 할당량 한도를 물어봅니다(`agy usage --json`). 결과는 하나의 터미널 대시보드, 편집기의 Usage 탭(`u`), 상태바 위젯으로 볼 수 있습니다. 토큰 읽기는 읽기 전용이며 내 컴퓨터에서 오프라인으로 이루어집니다. 실시간 할당량을 로컬 `agy`에 묻는 것은 `npx agy-powerline usage`뿐입니다(`--no-quota`로 끌 수 있습니다).

- [사용량 대시보드](#사용량-대시보드)
- [카드별 내용](#카드별-내용)
- [실시간 할당량과 할당량 주기](#실시간-할당량과-할당량-주기)
- [상태바에 토큰과 비용 표시하기](#상태바에-토큰과-비용-표시하기)
- [예산 설정하기](#예산-설정하기)
- [비용 추정 방식](#비용-추정-방식)
- [JSON이나 CSV로 내보내기](#json이나-csv로-내보내기)
- [읽는 것과 필요한 것](#읽는-것과-필요한-것)
- [자주 묻는 질문](#자주-묻는-질문)

## 사용량 대시보드

어느 터미널에서나 실행할 수 있습니다.

```bash
npx agy-powerline usage        # 최근 90일
npx agy-powerline usage 7d     # 또는 14d, 30d, 90d
```

같은 대시보드가 대화형 편집기(`npx agy-powerline`)의 Usage 탭(`u`)에도 있습니다. Enter로 기간을 7, 14, 30, 90일로 바꾸고, `r`로 대화를 다시 읽습니다.

<p align="center">
  <img src="../../../assets/screenshots/usage.png" alt="agy-powerline 사용량 대시보드: 토큰, 예상 비용, 캐시 적중률을 보여 주는 Today, Last 7d, Last 30d 카드, Gemini와 서드파티의 실시간 5시간·주간 할당량과 이번 주기 지출을 보여 주는 Quotas 카드, 90일 사용량 내역 옆의 Models 카드, 예산과 페이스를 보여 주는 Highlights 옆의 활동 히트맵" width="850" height="577">
</p>

## 카드별 내용

- **Today, Last 7d, Last 30d**: 전체 토큰, 예상 비용, 입력과 출력, 캐시 적중 비율(프롬프트 중 agy가 캐시에서 읽은 부분).
- **Models**: 모델마다 한 줄로, 해당 기간의 토큰, 비중, 비용. agy가 제공하는 모델은 그 기간에 쓰지 않았어도 흐리게 남아 있습니다. Google이 종료한 모델(Gemini 4 Argon과 Gemini Flash 계열)은 줄이 없지만, 그 토큰은 합계에 포함됩니다.
- **사용량 내역**: 카드가 짧도록 7~8줄. 7일이면 하루씩, 14, 30, 90일이면 각각 2, 4, 12일 단위로 나누고 날짜를 붙입니다. `--weekly`와 `--monthly`는 달력의 주나 월로 묶습니다.
- **활동 히트맵**: 최근 155일을 요일별로 다섯 단계 농도로 보여 주고, 현재와 최장 연속 일수, 가장 바쁜 요일도 표시합니다. `--heatmap`을 주면 선택한 기간으로 그립니다.
- **Quotas**(`usage` 명령만): agy가 알려 주는 계정의 5시간·주간 할당량과, 이번 할당량 주기에 쓴 양. [실시간 할당량과 할당량 주기](#실시간-할당량과-할당량-주기)를 참고하세요.
- **Highlights**: 예산과 사용 비율, 이어서 하루 평균, 100만 토큰당 비용, 가장 많이 쓴 날, 활동한 날 수.

## 실시간 할당량과 할당량 주기

`npx agy-powerline usage`는 설치된 agy에 계정 할당량도 물어보고(`agy usage --json`, agy 1.5.22 이상에 로그인 필요) 합계 아래 **Quotas** 카드에 보여 줍니다. Gemini와 서드파티, 5시간과 주간 할당량을 넓은 터미널에서는 격자로(제공자마다 한 열, 5시간 할당량 아래 주간 할당량), 좁은 터미널에서는 한 줄씩 표시합니다. 상태바의 할당량 막대와 같은 방식으로(카드 너비에 맞춰 늘려) 남은 비율(`"quotaMode": "used"`이면 쓴 비율), 페이스 마커, 리셋까지 남은 시간을 보여 줍니다. 지금 적용되지 않는 할당량(주간 할당량을 다 쓴 뒤의 서드파티 5시간 할당량 등)과, 기간이 아직 시작되지 않은 가득 찬 할당량은 흐린 한 줄로 표시됩니다(5시간 기간은 첫 요청과 함께 시작됩니다). 색은 테마와 `thresholds.quotaWarn` / `thresholds.quotaCrit`을 따릅니다.

주간 할당량의 리셋 시각으로 현재 할당량 주기, 즉 그 리셋 전 7일도 알 수 있습니다. 그래서 카드 끝에 **This cycle**로 주기 시작 이후의 토큰과 예상 비용(`tokensCycle`, `costCycle` 위젯과 같은 합계)과 어떤 할당량의 주기인지를 보여 줍니다. 두 위젯 중 하나에 `bucket`을 설정하면 주기를 고를 수 있고, 그렇지 않으면 해당 기간에 가장 많이 쓴 모델의 할당량 그룹이 됩니다. `tokensCycle`이나 `costCycle`의 `budget`은 다른 예산과 함께 Highlights에 나타납니다.

- agy는 내 로그인으로 Google 서버에 물어봅니다. agy-powerline 자체는 연결을 열지 않습니다. 최대 5초를 기다리며, 터미널에서는 그동안 흐린 "Asking agy for your quotas…" 줄이 표시됩니다.
- agy가 설치되지 않았거나, 너무 오래됐거나, 제때 응답하지 않거나, 실패하면(로그아웃, 오프라인) 카드가 이를 한 줄로 알리고 대시보드의 나머지는 평소처럼 출력됩니다.
- `--no-quota`는 agy를 전혀 부르지 않습니다. `--csv`도 부르지 않습니다.
- agy를 부르는 것은 명령뿐입니다. 편집기의 Usage 탭은 할당량을 보여 주지 않고 agy를 실행하지도 않습니다.

## 상태바에 토큰과 비용 표시하기

각 합계는 위젯으로도 쓸 수 있어서, 작업 중에 상태바에서 볼 수 있습니다. 편집기의 Widgets 탭(`a`)이나 `~/.agy-powerline/statusline.config.json`에서 추가하세요.

| 위젯                       | 보여 주는 범위                       |
| -------------------------- | ------------------------------------ |
| `tokensToday`, `costToday` | 오늘(내 시간대 기준)                 |
| `tokensWeek`, `costWeek`   | 최근 7일                             |
| `tokensCycle`, `costCycle` | 현재 7일 할당량 주기(리셋 시각 기준) |
| `tokensMonth`, `costMonth` | 최근 30일                            |
| `totalTokens`, `cost`      | 이번 세션만(agy가 알려 주는 대로)    |

[바로 쓰는 설정](../../guides/statusline-configs.md)(영어)에 시작점으로 쓸 비용 예산 상태바가 있고, 이 위젯들의 모든 옵션은 [설정](../../configuration.md#widgets)(영어)에 있습니다.

## 예산 설정하기

토큰이나 비용 위젯에 `budget`을 주면 사용 비율을 보여 주고, 예산에 가까워지면 주의 색과 위험 색으로 바뀝니다.

```json
{
  "widgets": [
    { "id": "costWeek", "budget": 50 },
    { "id": "tokensToday", "budget": 2000000, "budgetMode": "remaining" }
  ]
}
```

- `"budgetMode": "remaining"`은 쓴 양 대신 남은 양(`$12.40 left (25%)`)을 보여 줍니다.
- `"overage": 10`은 예산을 느슨한 목표로 만듭니다. 예산을 넘으면 주의 색, 예산과 초과분을 합친 값을 넘을 때만 위험 색입니다.
- `"showAbove": 50`은 예산의 50%를 쓸 때까지 위젯을 숨깁니다.

대시보드의 Highlights 카드에도 같은 예산이 나오므로 agy를 열지 않고 확인할 수 있습니다. `tokensCycle`과 `costCycle`의 예산은 주기의 리셋 시각이 필요하므로, agy가 할당량을 준 뒤의 `npx agy-powerline usage`에만 표시됩니다. 편집기에서는 Widgets › 토큰 또는 비용 위젯 › Budget에서 설정합니다.

## 비용 추정 방식

비용은 추정값이며 항상 `~`와 함께 표시됩니다. agy가 제공하는 모델에 대해 토큰을 Gemini API와 Claude API 정가(입력, 출력, 캐시 읽기, 캐시 쓰기를 각각의 단가)로 계산합니다. 청구서가 아닙니다. agy 플랜은 할당량이 있는 구독이므로, 이 금액은 같은 작업을 API 가격으로 했을 때의 비용과 그것이 어느 모델에 쓰였는지를 알려 줍니다.

내장 단가는 Gemini Helium, Gemini 4 Hydrogen, Neon, Carbon과 Claude Opus 및 Sonnet 5.5를 포함합니다. Gemini Helium은 요금표에 암시적 캐싱만 기재되어 있어 캐시 쓰기 요금이 없습니다. 2027년 1월 12일부터 Gemini 4 Hydrogen, Neon, Carbon의 캐시 쓰기는 입력 단가의 1.25×로 계산되며, 그 이전 날짜는 입력 단가를 유지합니다.

가격이 내장되지 않은 모델에는 대체 단가를 씁니다. 직접 정한 단가를 쓰려면 설정에 `pricing` 맵을 추가하세요(방법은 [설정](../../configuration.md#widgets), 영어). 쓸 수 없는 항목은 `doctor`가 알려 줍니다.

## JSON이나 CSV로 내보내기

```bash
npx agy-powerline usage 30d --json   # 전체 요약을 스크립트용으로
npx agy-powerline usage 30d --json --no-quota   # agy에 묻지 않고 같은 내용을
npx agy-powerline usage 30d --csv    # 하루 한 줄: 토큰, 캐시 적중, 예상 USD, 캐시 절약액
```

`--weekly`와 `--monthly`를 주면 CSV가 주나 월마다 한 줄이 됩니다. `--json`에서는 `quota` 객체에 agy가 준 할당량(`fetchedAt`, id별 `buckets`, `cycle`)이 들어가고, 받지 못하면 `{ "error": "not_installed" }`(또는 `too_old`, `timeout`, `failed`)가 들어갑니다. `--no-quota`를 주면 `quota`가 빠집니다.

## 읽는 것과 필요한 것

- agy의 대화 데이터베이스(`~/.gemini/antigravity-cli/conversations/*.db`)를 읽기 전용으로 읽습니다. 토큰 수, 모델 이름, 응답 ID(포크된 대화로 복사된 응답을 포함해 같은 응답을 두 번 세지 않도록), 타임스탬프만 읽고 메시지는 읽지 않습니다.
- 설치 폴더의 `.usage-cache.json`에는 데이터베이스별로 활성 위젯이나 `usage` 명령이 필요로 하는 일수만큼의 요청 단위 토큰 수, 타임스탬프, 응답 ID의 잘린 SHA-256 해시(원본 ID는 저장하지 않음)가 보관되며 모델 이름은 대화마다 한 번만 저장됩니다. 따라서 대화는 바뀌었거나 더 넓은 기간의 이전 기록이 필요할 때만 다시 읽고 포크에 복사된 응답은 한 번만 셉니다. `--refresh`는 전부 다시 읽습니다.
- 텔레메트리가 없고, agy-powerline은 네트워크 연결을 열지 않습니다. `usage` 명령은 설치된 `agy usage --json`을 실행하고, 그것이 내 로그인으로 Google 서버에 물어봅니다. `--no-quota`로 끌 수 있습니다. [보안](../../../SECURITY.md)(영어)을 참고하세요.
- 내장 `node:sqlite`를 쓰기 때문에 Node.js 22.13 이상이 필요합니다. 오래된 Node에서는 대시보드가 이를 알려 주고 토큰·비용 위젯은 숨겨집니다. 상태바의 나머지는 Node 20에서 동작합니다.
- 읽을 수 없는 대화(잠김, 사용 중, agy 형식이 아님)는 제외되고 건너뜀으로 셉니다. `agy conversations clean`으로 지운 대화는 합계에서도 빠지고, `agy conversations compact`는 모든 수를 유지합니다.

## 자주 묻는 질문

### Antigravity 사용량은 어디서 확인하나요?

터미널에서는 `agy usage`가 할당량 한도를, `npx agy-powerline usage`가 여기에 토큰과 예상 비용까지 보여 줍니다. 작업 중에는 agy 상태바의 `tokensToday`, `costToday`, 할당량 위젯으로 볼 수 있습니다. 편집기(`npx agy-powerline`)에서는 Usage 탭(`u`)입니다.

### Antigravity CLI는 사용량을 어디에 저장하나요?

내 컴퓨터의 대화 데이터베이스 `~/.gemini/antigravity-cli/conversations/*.db`에 대화마다 하나씩, 각 응답의 토큰 수와 함께 저장합니다. agy-powerline은 이를 읽기 전용으로 읽고 활성 위젯이나 `usage`에 필요한 일수만큼의 요청 단위 수(대화당 한 번 저장되는 모델 이름과 해시된 응답 ID 포함)를 설치 폴더의 `.usage-cache.json`에 보관합니다.

### Antigravity 요금은 얼마인가요?

agy 플랜은 사용량 한도가 있는 구독이므로, 내는 돈은 플랜 요금입니다. 대시보드의 비용은 같은 토큰을 Gemini API와 Claude API 정가로 썼을 때의 금액으로, 날짜와 모델을 비교하는 데 유용하지만 청구서는 아닙니다.

### 모델별 사용량을 볼 수 있나요?

네. Models 카드가 모델마다 해당 기간의 토큰, 비중, 예상 비용을 보여 주고, `--json`으로 같은 합계를 스크립트용으로 내보낼 수 있습니다.

### agy-powerline이 내 사용량을 어딘가로 보내나요?

아니요. 텔레메트리가 없고 네트워크 연결도 열지 않습니다. `npx agy-powerline usage`만 설치된 `agy usage --json`을 실행하며, 그것이 내 로그인으로 Google 서버에 할당량을 물어봅니다. `--no-quota`로 끌 수 있습니다.
