# Antigravity 할당량과 사용량 한도 확인하는 방법

Antigravity 할당량을 확인하려면 터미널에서 `agy usage`를 실행하세요. Google Antigravity CLI(`agy`)가 각 사용량 한도가 얼마나 남았는지, 언제 리셋되는지 보여 줍니다. 한도는 모델 계열마다 두 가지로, 5시간 한도와 7일(주간) 한도가 있습니다. Gemini 모델용 한 쌍, Anthropic 모델(Claude, Sonnet)용 한 쌍입니다. 작업하는 동안 계속 보고 싶다면 agy-powerline이 새로 고칠 때마다 `agy` 상태바에 표시해 줍니다. 리셋까지의 카운트다운과, 리셋 전까지 할당량이 버틸지 알려 주는 페이스 마커도 함께 표시됩니다. `npx agy-powerline`으로 설치하고 `agy`를 한 번 다시 시작하세요.

대화별 토큰 합계와 예상 비용(USD)은 [Antigravity 토큰 사용량과 비용 확인하기](antigravity-usage-and-cost.ko.md)를 참고하세요.

- [명령 하나로 할당량 확인하기](#명령-하나로-할당량-확인하기)
- [할당량 기간](#할당량-기간)
- [할당량 막대 읽는 법](#할당량-막대-읽는-법)
- [필요한 것만 표시하기](#필요한-것만-표시하기)
- [다 쓰기 전에 경고 받기](#다-쓰기-전에-경고-받기)
- [터미널 없이 페이스 확인하기](#터미널-없이-페이스-확인하기)
- [자주 묻는 질문](#자주-묻는-질문)

## 명령 하나로 할당량 확인하기

```bash
agy usage                  # 각 할당량의 남은 양과 리셋 시간(텍스트)
agy usage --json           # 같은 내용을 스크립트용으로
npx agy-powerline usage    # 할당량에 더해 토큰과 예상 비용까지
```

`agy usage`는 agy에 로그인되어 있어야 합니다(`agy login --status`로 확인할 수 있습니다). `npx agy-powerline usage`는 설치된 agy에 같은 할당량을 물어보고, 사용한 양을 더해 보여 줍니다. [실시간 할당량과 할당량 주기](antigravity-usage-and-cost.ko.md#실시간-할당량과-할당량-주기)를 참고하세요.

## 할당량 기간

agy는 각 할당량의 상태를 "버킷"으로 상태 라인에 보냅니다. 남은 비율(`remaining_fraction`)과 리셋 시각입니다. 지금까지 확인된 버킷은 다음과 같습니다.

| 버킷                 | 기간       | 대상                                               |
| -------------------- | ---------- | -------------------------------------------------- |
| `gemini-5h`          | 5시간      | Google Gemini 모델(Helium, Hydrogen, Neon, Carbon) |
| `gemini-weekly`      | 7일        | Google Gemini 모델(Helium, Hydrogen, Neon, Carbon) |
| `3p-5h`, `3p-weekly` | 5시간, 7일 | Anthropic 모델(Claude, Sonnet)                     |

지금 적용되지 않는 버킷은 `disabled`로 올 수 있고, 상태바는 기본적으로 이를 숨깁니다. `3p-weekly`가 `0%`일 때 Antigravity가 `3p-5h`를 `disabled`로 표시하면, `thirdPartyFiveHour`에 `"showDisabled": true`를 설정해 그 값을 계속 보이게 하거나, 전역으로 `"zeroFiveHourWhenWeeklyEmpty": true`를 설정해 대응하는 7일 할당량이 `0%`일 때 모든 5시간 할당량 위젯이 `0.0% rem`(`100.0% used`)을 표시하게 할 수 있습니다. 자세한 내용은 [페이로드 레퍼런스](../../payload.md#quota-buckets)(영어)에 있습니다.

## 할당량 막대 읽는 법

기본 상태바는 두 번째 줄에 Gemini의 5시간, 7일 할당량을 각각 리셋 타이머와 함께 표시합니다.

```
⏳ •••••●••••••  72.0% rem   🔄 Reset: 2hr 47m
📅 •••••••••●••  21.0% rem   🔄 Reset: 1d 17h
```

옅은 점은 할당량을 쓸수록 왼쪽부터 채워집니다. 큰 점 `●`이 **페이스 마커**로, 기간 중 시간이 어디까지 흘렀는지 표시합니다. 5시간 기간 중 2시간이 지났다면 40% 위치에 있습니다.

- **채워진 부분이 마커보다 뒤**(위의 5시간 막대): 시간이 흐르는 것보다 느리게 쓰고 있습니다. 이 속도라면 리셋까지 버팁니다.
- **채워진 부분이 마커를 넘음**(위의 7일 막대): 더 빨리 쓰고 있습니다. 이 속도라면 리셋 전에 다 씁니다.

마커에는 추가 데이터가 필요 없습니다. agy가 이미 보내는 리셋 시각과, 5시간·7일이라는 정해진 기간 길이로 계산합니다. 자세한 내용은 [할당량 페이스 마커](../../configuration.md#quota-pace-marker)(영어)를 참고하세요.

## 필요한 것만 표시하기

- **`quotas` 프리셋**: 플랜과 모델을 맨 앞에, 5시간과 7일 할당량을 나란히, 서드파티 할당량을 그 아래에 둡니다. `npx agy-powerline preset quotas`
- **`quota` 위젯**: 사용 중인 모델에서 가장 먼저 바닥날 버킷만 리셋 시간과 함께 보여 줍니다. `⏳ Quota: 7d 21.0% rem · 1d 17h` `compact` 프리셋은 이 위젯으로 상태바를 한 줄로 유지합니다.
- **막대 대신 퍼센트**: `fiveHourPct`와 `weeklyPct`.
- **카운트다운 대신 정확한 리셋 시각**: 리셋 위젯이 시각이나 둘 다를 표시하도록 설정합니다([리셋 시간과 시계](../../configuration.md#reset-times-and-clock), 영어).
- **부족할 때만 표시**: 할당량 위젯에 `showBelow`를 주세요. 예를 들어 `{ "id": "weeklyBar", "showBelow": 50 }`이면 절반을 쓸 때까지 숨겨집니다.

모두 `npx agy-powerline`이나 [브라우저 설정 도구](https://agy-powerline.com/configure/)에서 추가하거나 뺄 수 있습니다.

## 다 쓰기 전에 경고 받기

할당량 위젯은 30% 이하로 남으면 주의 색으로, 10%에서 위험 색으로 바뀝니다. 기준은 `thresholds.quotaWarn`과 `thresholds.quotaCrit`으로, 위젯별로는 `warn`과 `crit`으로 바꿀 수 있고, `blink`로 위험한 할당량을 깜박이게 할 수 있습니다([알림과 임계값](../../configuration.md#alerts-and-thresholds), 영어).

`colorblind-dark`와 `colorblind-light` 테마에서는 세 가지 색이 색각 이상이 있는 사용자에게도 뚜렷하게 구분됩니다.

## 터미널 없이 페이스 확인하기

[할당량 페이스 계산기](https://agy-powerline.com/quota-calculator/)는 페이스 마커와 같은 계산을 합니다. 남은 비율과 리셋까지 남은 시간을 입력하면, 리셋까지 버틸지, 못 버틴다면 대략 언제 바닥나는지 알려 줍니다.

## 자주 묻는 질문

### Antigravity 할당량은 언제 리셋되나요?

한도마다 각자의 시계로 리셋됩니다. 5시간 할당량은 기간이 시작되고 5시간 뒤에 리셋되며, 기간은 첫 요청과 함께 시작됩니다. 주간 할당량은 기간이 시작되고 7일 뒤에 리셋됩니다. 각각 남은 시간은 `agy usage`로 볼 수 있고, 상태바의 리셋 위젯(`🔄 Reset: 2hr 47m`)에도 표시됩니다.

### 할당량을 직접 리셋(초기화)할 수 있나요?

아니요. agy에는 할당량을 리셋하는 명령이 없습니다. 각 할당량은 agy가 알려 주는 시각에 저절로 리셋됩니다. 다 썼다면 리셋을 기다리거나, 자체 할당량이 있는 다른 계열의 모델로 바꾸세요.

### Gemini와 Claude는 같은 할당량을 쓰나요?

아니요. agy는 Gemini 모델(Helium, Hydrogen, Neon, Carbon)을 `gemini-5h`와 `gemini-weekly`에, Anthropic 모델(Claude, Sonnet)을 서드파티 `3p-5h`와 `3p-weekly`에 계산합니다. 상태바는 두 쌍을 모두 표시할 수 있고, `quota` 위젯은 사용 중인 모델을 따라갑니다.

### 리셋까지 할당량이 버틸지 어떻게 알 수 있나요?

쓴 할당량과 기간 중 지난 시간을 비교하면 됩니다. 상태바의 페이스 마커가 이를 대신해 줍니다. 채워진 부분이 마커보다 뒤면 이 속도로 버티고, 넘으면 먼저 바닥납니다. 퍼센트 위젯(`fiveHourPct`, `weeklyPct`, `quota`)에 `"forecast": "countdown"`을 주면 대략 언제 바닥나는지도 표시합니다([소진 예측](../../configuration.md#run-out-forecast-forecast), 영어). 터미널이 없다면 [할당량 페이스 계산기](https://agy-powerline.com/quota-calculator/)를 쓰세요.

### 할당량과 agy-powerline이 보여 주는 비용은 같은 건가요?

아니요. 할당량은 플랜의 사용량 한도입니다. 비용은 같은 토큰을 공개 API 가격으로 썼을 때의 예상 금액으로, 모델과 날짜를 비교하는 데 씁니다. [비용 추정 방식](antigravity-usage-and-cost.ko.md#비용-추정-방식)을 참고하세요.
