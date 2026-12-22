# Antigravity CLI에 상태 라인을 추가하는 방법

Antigravity CLI(`agy`)는 원하는 명령의 출력을 상태바로 그릴 수 있습니다. `~/.gemini/antigravity-cli/settings.json`의 `statusLine`에 명령을 설정하면 agy가 새로 고칠 때마다 그 명령을 실행하고, 세션 JSON을 표준 입력으로 넘긴 뒤 출력 결과를 표시합니다. 가장 빠른 방법은 `npx agy-powerline`을 실행하고 agy를 한 번 다시 시작하는 것입니다. 꼭 필요한지 고민된다면 [agy 기본 상태바와 커스텀 상태 라인 비교](../../guides/antigravity-vs-native-statusline.md)(영어)를 참고하세요.

- [명령 하나로 설정하기](#명령-하나로-설정하기)
- [`statusLine` 설정](#statusline-설정)
- [명령이 받는 데이터](#명령이-받는-데이터)
- [직접 상태 라인 만들기](#직접-상태-라인-만들기)
- [잘 동작하는지 확인하기](#잘-동작하는지-확인하기)
- [자주 묻는 질문](#자주-묻는-질문)

## 명령 하나로 설정하기

Node.js 20 이상과 agy가 필요합니다.

```bash
npx agy-powerline
```

상태 라인 스크립트를 `~/.agy-powerline`에 복사하고, agy의 `settings.json`에 `statusLine` 항목을 추가한 뒤, 프리셋·레이아웃·테마를 고를 수 있는 실시간 미리보기 편집기를 엽니다. 기존 내용을 바꾸기 전에는 먼저 묻고 `settings.json`의 백업을 남깁니다. 새 설정을 읽도록 agy를 한 번 다시 시작하세요. 모든 단계는 [설치 시 수행되는 작업](../../install.md#what-init-does)(영어)에 정리되어 있습니다.

agy 안에서 agy-powerline을 플러그인으로 설치하고, 설정 스킬이 `init`을 실행하게 할 수도 있습니다([agy 안에서 설치하기](../../install.md#install-from-inside-agy-plugin), 영어).

## `statusLine` 설정

`statusLine`은 `type`을 `command`로 지정하고 실행할 `command`를 넣습니다(선택 항목으로 `enabled`, `padding`, `stack_with_default`가 있습니다). 모든 속성은 Google의 [Status line customization](https://antigravity.google/docs/cli/statusline)에 문서화되어 있습니다. Antigravity는 `command` 앞의 `~`를 확장하지만, 여러 셸과 Windows `cmd /c`를 고려하면 전체 경로를 쓰는 편이 가장 안전합니다.

```json
{
  "statusLine": {
    "type": "command",
    "command": "'/home/you/.agy-powerline/statusline.sh'"
  }
}
```

- **macOS 및 Linux:** 명령은 `sh -c`로 실행되므로 공백이 들어갈 수 있는 경로는 따옴표로 감싸세요. `init`은 Node를 실행하는 런처 `statusline.sh`를 가리키므로, 설치할 때 쓴 Node를 업그레이드하거나 지워도 `PATH`에서 Node를 찾습니다.
- **Windows:** agy는 명령을 `cmd /c`로 실행합니다. `.cmd` 파일을 지정하고 경로에 따옴표를 붙이지 마세요: `"command": "C:/Users/you/.agy-powerline/statusline.cmd"`.
- **agy 안에서:** `/statusline <command>`로 설정하고, `/statusline`(또는 `on`/`enable`, `off`/`disable`)로 켜고 끄며, `/statusline delete`(또는 `/statusline reset`)로 기본 상태바로 되돌립니다.

`init`으로 agy 기본 상태바를 남긴 채 아래에 표시하거나(`--stack`), 위에 빈 줄을 둘 수도 있습니다(`--padding <n>`). 운영체제별 정확한 명령은 [수동 설정](../../install.md#setting-it-up-by-hand)(영어)을 참고하세요.

## 명령이 받는 데이터

새로 고칠 때마다 명령은 stdin으로 JSON 객체 하나를 받습니다. 모델, 컨텍스트 윈도우, 할당량, 폴더, 에이전트 상태, 터미널 너비 등이 들어 있습니다. 예:

```json
{
  "model": { "id": "Gemini 4 Hydrogen (High)", "display_name": "Gemini 4 Hydrogen (High)" },
  "context_window": { "context_window_size": 1048576, "used_percentage": 10.42 },
  "quota": {
    "gemini-5h": { "remaining_fraction": 0.979, "reset_in_seconds": 17042 }
  },
  "terminal_width": 198
}
```

지금까지 확인된 모든 필드와 타입, 예시는 [페이로드 레퍼런스](../../payload.md)(영어)에 있습니다.

## 직접 상태 라인 만들기

stdin을 읽고 텍스트를 출력하는 프로그램이면 무엇이든 동작합니다. Node.js로 만든 최소 예시:

```js
let input = "";
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  const data = JSON.parse(input || "{}");
  const left = data.quota?.["gemini-5h"]?.remaining_fraction;
  const quota = typeof left === "number" ? ` · 5h ${Math.round(left * 100)}% left` : "";
  console.log(`${data.model?.display_name ?? "agy"}${quota}`);
});
```

agy가 새로 고칠 때마다 실행하므로 다음 사항을 챙겨야 합니다.

- **모든 필드를 선택 사항으로 다루기.** 지금 일어나지 않는 일과 관련된 필드는 빈 값 대신 아예 빠지는 경우가 많습니다.
- **빠르게 끝내고 오류로 중단되지 않기.** 잘못된 입력에서는 스택 트레이스 대신 짧은 텍스트(또는 빈 출력)를 내보내고 끝내세요.
- **페이로드 텍스트를 그대로 출력하지 않기.** 브랜치 이름과 제목에는 터미널 제어 문자가 섞일 수 있으므로 먼저 제거하세요.
- **빠르게 유지하기.** 새로 고칠 때마다 다른 프로그램을 띄우면 agy가 느려집니다. 캐시할 수 있는 것은 캐시하세요. agy는 5초를 넘는 실행을 중단합니다.

직접 만들고 싶지 않다면 테마, 레이아웃, 편집기를 갖춘 agy-powerline이 이 작업을 모두 처리합니다.

## 잘 동작하는지 확인하기

```bash
npx agy-powerline doctor
```

`doctor`는 설치 상태를 점검하고, 샘플 JSON으로 설정된 명령을 실행해 출력과 소요 시간을 보여 줍니다. agy 없이 상태바를 미리 보려면 `npx agy-powerline render --demo`를 실행하세요. 상태바가 보이지 않으면 [문제 해결](troubleshooting.ko.md)을 참고하세요.

## 자주 묻는 질문

### agy의 상태 라인 설정은 어디에 있나요?

`~/.gemini/antigravity-cli/settings.json`(Windows에서는 `%USERPROFILE%\.gemini\antigravity-cli\settings.json`)의 `statusLine`에 있습니다. `npx agy-powerline`이 백업을 남기고 대신 설정해 줍니다.

### agy는 상태 라인 명령을 얼마나 자주 실행하나요?

[Google 문서](https://antigravity.google/docs/cli/statusline)에 따르면 에이전트 상태가 바뀔 때마다, 최대 300ms에 한 번 실행됩니다. 매번 세션 JSON이 표준 입력으로 전달됩니다.

### 상태 라인이 갑자기 보이지 않는 이유는 무엇인가요?

agy는 5초를 넘는 실행을 중단하고, 30번 연속 실패하면 해당 세션 동안 명령 실행을 멈춥니다. 명령을 고친 뒤 agy 안에서 `/statusline enable`을 입력하세요. `npx agy-powerline doctor`는 샘플 JSON으로 설정된 명령을 실행해 출력과 소요 시간을 보여 줍니다.

### Windows에서도 커스텀 상태 라인이 동작하나요?

네. agy는 명령을 `cmd /c`로 실행하므로 경로에 따옴표를 붙이지 않고 `.cmd` 파일을 지정하세요. `npx agy-powerline`이 그 `.cmd` 런처를 만들어 주며 cmd와 PowerShell 모두에서 동작합니다.

### agy 기본 상태바도 함께 유지할 수 있나요?

네. `statusLine`에 `"stack_with_default": true`를 넣으면 agy 기본 상태바 아래에 명령 출력이 표시됩니다. `npx agy-powerline init --stack`이 그렇게 설정해 줍니다. [agy 기본 상태바와 커스텀 상태 라인 비교](../../guides/antigravity-vs-native-statusline.md)(영어)도 참고하세요.
