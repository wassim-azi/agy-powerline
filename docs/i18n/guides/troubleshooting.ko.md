# 문제 해결

- [먼저 `doctor` 실행하기](#먼저-doctor-실행하기)
- [자주 겪는 문제](#자주-겪는-문제)
- [버그 신고하기](#버그-신고하기)
- [페이로드 기록하기](#페이로드-기록하기)

## 먼저 `doctor` 실행하기

```bash
npx agy-powerline doctor
```

아무것도 바꾸지 않고 설치 상태를 점검합니다. 플랫폼(WSL 표시 포함), Node 바이너리, 설치 폴더, 설정 파일 경로, settings 파일 경로, 설정된 `statusLine.command`, 런처가 실행하는 Node(`launcher node`), `$TERM` / `$COLORTERM`과 색 깊이를 출력하고 글리프 테스트(`  󰊤 ⚡ 💻 🌿 ⏳ 💾`)를 실행합니다.

그다음 아래 항목을 보고합니다: 터미널에 `AGY_POWERLINE_DISABLE`이 설정된 경우(참고 사항으로 표시하며 실시간 확인은 이 변수 없이 실행), WSL 위의 Windows용 Node, Node를 찾지 못하는 런처, 저장된 Node가 사라진 경우(런처가 대신 `PATH`의 Node를 쓰면 경고), 오래된 설치 스크립트(해결: `npx agy-powerline init --yes`), 없는 `statusline.js`, 현재 설치와 다른 명령, 빠진 `statusLine.command`, `false`로 설정된 `statusLine.enabled`, 그리고 (Windows에서) 실행 명령을 깨뜨리는 문자가 들어 있는 설치 폴더 이름. 점검 실패로 처리하지 않는 경고로, 상태바가 쓸 수 없어 건너뛰는 설정(알 수 없는 위젯·설정, `used`나 `remaining`이 아닌 `budgetMode`, 0–100을 벗어난 `showAbove` / `showBelow`, 알 수 없는 `bucket`), 잘못된 `overage` 값, 잘못된 `pricing` 항목도 함께 보여 줍니다. 마지막으로 샘플 JSON으로 설정된 명령을 실행해 첫 번째 출력 줄과 소요 시간을 표시합니다.

## 자주 겪는 문제

- **`'agy' is not recognized as an internal or external command`(Windows) 또는 `agy: command not found`:** Google Antigravity CLI(`agy`)가 아직 설치되지 않았거나 해당 폴더가 셸의 `PATH`에 없습니다. `agy`를 설치한 뒤 새 터미널을 열고 Windows에서는 `where.exe agy`(macOS, Linux, WSL에서는 `which agy`)로 확인하세요. `npx` / `node`를 찾지 못하거나 Node 업그레이드 뒤 상태바 자체가 멈춘 경우에는 아래 Node 항목을 보고 `npx agy-powerline doctor`를 실행하세요.
- **깨진 글리프(네모나 물음표):** 터미널 글꼴에 Nerd Font 글리프가 없습니다. [Nerd Font](https://www.nerdfonts.com/)를 설치하거나 편집기(`npx agy-powerline`)의 Settings 탭(`i`)에서 **ASCII mode**를 켜세요. [터미널](../../configuration.md#terminals-ascii-mode-colors-narrow-windows)(영어)을 참고하세요.
- **Node를 업그레이드하거나 삭제한 뒤 상태바가 사라짐**(nvm, fnm, Volta, Homebrew, 재설치 등): 런처는 `init`을 실행한 Node(Homebrew의 경우 `brew upgrade`를 따라가는 `opt` 또는 `bin` 링크)를 먼저 실행하고, 그 파일이 사라지면 `PATH`의 첫 번째 `node`를 실행합니다. 상태바가 비어 있는 경우는 agy의 `PATH`에 Node가 아예 없거나, 런처 도입 전 설치가 아직 Node를 직접 실행하는 경우뿐입니다(`doctor`가 알려 줍니다). `npx agy-powerline`을 한 번 실행해 지금 쓰는 Node를 저장한 뒤 `agy`를 다시 시작하세요. `doctor`는 런처가 쓰는 Node를 `launcher node` 아래에 보여 줍니다. [설치 시 수행되는 작업](../../install.md#what-init-does)(영어)을 참고하세요.
- **agy 문제인지 상태바 문제인지 확인하기:** `AGY_POWERLINE_DISABLE=1 agy`(PowerShell: `$env:AGY_POWERLINE_DISABLE = "1"; agy`)로 agy를 시작하세요. 상태바를 끈 상태에서도 문제가 남으면 agy 쪽 문제입니다. [한 세션만 상태바 숨기기](../../configuration.md#hide-the-bar-for-one-session)(영어)를 참고하세요.
- **업데이트 후에도 상태바가 바뀌지 않음:** `npx agy-powerline init --yes`를 실행한 뒤 `agy`를 다시 시작하세요. [업그레이드](../../install.md#upgrading)(영어)를 참고하세요.
- **`[agy-powerline: invalid statusline.config.json, showing defaults]`:** 설정 파일에 JSON 오류(주로 마지막 쉼표)가 있습니다. 파일을 고치거나 지울 때까지 상태바는 기본값을 쓰며 `doctor`가 정확한 오류를 출력합니다. 대화형 편집기(`npx agy-powerline`), `import`, `theme`/`gradient`/`layout`/`preset`/`caps` 명령은 그때까지 저장을 거부하고, `export`도 기본값을 대신 내보내지 않아 위젯 설정이 덮어써지지 않습니다.
- **`init`이 `settings.json` 수정을 거부함:** 파일이 순수 JSON이 아닙니다(주석, 마지막 쉼표 등). 파일을 고치거나 `statusLine` 항목을 직접 추가하세요: [수동 설정](../../install.md#setting-it-up-by-hand)(영어) 참고.
- **Windows: 상태바가 시작되지 않음:** 설치 폴더 경로에 `&`, `(`, `^`, `,`, `;`, `=`가 들어 있을 수 있습니다. [설치 시 수행되는 작업](../../install.md#what-init-does)(영어)을 참고하세요.
- **`agy` 안에 `⚠ Statusline disabled after 30 consecutive failures.`가 뜸:** Antigravity는 상태 라인 새로 고침을 최대 300ms에 한 번으로 제한하고, 5초를 넘는 실행을 중단하며, 30번 연속 실패하면 그 세션 동안 커스텀 상태바를 비활성화합니다. `npx agy-powerline doctor`로 실패 원인을 확인하고(깨진 Node 경로 또는 느린 `exec` 명령을 수정), `agy` 안에서 `/statusline enable`을 실행하세요.
- **토큰이나 비용 위젯이 보이지 않거나 `npx agy-powerline usage`가 Node.js 22.13+가 필요하다고 함:** 이 기능들은 Node 내장 `node:sqlite`로 agy의 대화 데이터베이스를 읽으므로 Node.js 22.13 이상이 필요합니다. 더 오래된 Node에서는 숨겨지며 `doctor`가 이를 알려 줍니다. 설치 직후에도 너무 낮은 합계를 보이지 않도록 모든 대화를 한 번 읽을 때까지 숨겨집니다. agy가 기록 중인 대화는 한 번의 읽기에서 건너뛸 수 있으며 `npx agy-powerline usage --refresh`로 모두 다시 읽을 수 있습니다. [Antigravity 토큰 사용량과 비용 확인하기](antigravity-usage-and-cost.ko.md)를 참고하세요.
- **데모에는 보이는데 실제 상태바에는 없는 위젯이 있음:** `render --demo`는 샘플 데이터를 씁니다. `sandbox`, `artifacts`, `tasks` 같은 위젯은 실제 세션에 샌드박스, 아티팩트 또는 백그라운드 작업이 있을 때까지 숨겨집니다.
- **`3P 5h`(`thirdPartyFiveHour`)가 미리보기/데모에는 나오는데 `agy`에서는 안 나옴:** Antigravity는 해당 버킷이 활성화되지 않을 때(보통 `3p-weekly`가 `0%`일 때) `quota["3p-5h"].disabled: true`를 보내며 `AGY_POWERLINE_DEBUG=1`로 확인할 수 있습니다. `thirdPartyFiveHour`에서 **Show disabled**(`"showDisabled": true`)를 켜 원시 페이로드 값을 표시하거나, Settings(`i`)에서 **Zero 5h when 7d is 0%**(`"zeroFiveHourWhenWeeklyEmpty": true`)를 켜 해당 7일 할당량이 `0%`일 때 `0.0% rem`을 표시할 수 있습니다.

## 버그 신고하기

agy-powerline은 실제로 무엇이 잘못되었는지 버그 신고에 담을 수 있도록 작은 **문제 로그** `~/.agy-powerline/agy-powerline.log`를 내 컴퓨터에 보관합니다. 어디로도 전송되지 않으며, 파일을 직접 첨부할 때만 컴퓨터 밖으로 나갑니다.

```bash
npx agy-powerline report              # 보고서 출력
npx agy-powerline report -o report.md # 또는 첨부용 파일로 저장
```

먼저 직접 읽어 보세요. 일반 텍스트이며 포함된 내용은 아래에 모두 적혀 있습니다. 그다음 [GitHub 이슈](https://github.com/wassim-azi/agy-powerline/issues)에 붙여 넣거나 파일을 첨부하세요.

**보고서에 포함되는 내용**

- agy-powerline이 겪은 **문제**: 비정상 종료, 깨진 설정, 읽을 수 없는 페이로드, 1초 안에 오지 않은 페이로드, 느린 새로 고침(750ms 초과, 켜져 있던 위젯 ID 포함), `exec` 시간 초과, `git` 시간 초과. 각 항목은 횟수, 오류 종류, 관련된 agy-powerline 자체 코드 줄, agy-powerline·Node·Antigravity 버전과 함께 한 번씩만 기록됩니다.
- **시스템 정보**: OS와 버전, CPU 모델과 스레드 수, 전체/사용 메모리, 설치 드라이브의 여유 공간, 부하 평균, 터미널 종류와 색 지원, 셸 이름, Node의 전체 로케일 데이터 포함 여부.
- **설정 상태**: 설치된 스크립트가 CLI와 일치하는지, Antigravity가 이 설치를 가리키는지, 설정이 유효한지, 레이아웃, 테마, 파워라인 스타일, 켜기/끄기 옵션, 위젯 ID 목록.

**절대 포함되지 않는 내용**: 이름, 사용자 이름, 호스트 이름; 모든 파일·폴더 경로; 이메일, 세션·대화 ID, Antigravity의 모델 텍스트나 토큰 수; 브랜치 이름, 작업 디렉터리, 원격 URL; `exec` 명령과 그 출력; 사용자 지정 텍스트나 라벨; IP 또는 네트워크 정보; 시간대나 로케일. 오류 메시지는 기록 전에 경로, 이메일, URL, IP 주소, 토큰처럼 보이는 부분을 지우고 JSON 오류는 줄과 열만 남깁니다.

로그는 최대 200건(256KB)을 유지하며 같은 문제의 반복은 최대 1분에 한 번만 셉니다. `npx agy-powerline report --clear`로 비울 수 있고 `uninstall --delete`로 삭제됩니다.

**끄는 방법**: `statusline.config.json`에 `"log": false`를 넣거나 환경 변수 `AGY_POWERLINE_LOG=0`을 설정하세요(설정 파일 자체가 깨져 있어도 동작합니다).

`npx agy-powerline doctor --markdown`은 더 짧은 진단 표를 출력하며 홈 폴더를 `~`로 표시합니다.

## 페이로드 기록하기

Antigravity가 상태 라인으로 보내는 JSON을 기록하려면 `AGY_POWERLINE_DEBUG=1`을 설정하세요.

```bash
# Windows PowerShell:
$env:AGY_POWERLINE_DEBUG="1"

# macOS / Linux:
export AGY_POWERLINE_DEBUG=1
```

다음에 Antigravity가 상태바를 새로 고치면 페이로드가 `~/.agy-powerline/last-payload.json`에 저장되며 매번 이전 내용을 덮어씁니다(끝나면 변수를 해제하세요). `render --dump-payload <file>`이나 `AGY_POWERLINE_DUMP_PAYLOAD=<file>`로 다른 곳에 저장할 수 있으며, 상대 경로로 준 `AGY_POWERLINE_DUMP_PAYLOAD`는 프로젝트가 아니라 설치 폴더에 저장됩니다.

이 파일은 이슈에 안전하게 첨부할 수 있습니다. 상태바가 쓰는 필드(모델, 할당량, 토큰, 컨텍스트, 에이전트 상태, 카운터, 버전)만 남기고 이메일과 세션·대화 ID는 절대 기록하지 않으며, 경로는 `/home/user/project` 같은 자리 표시자로, 브랜치 이름과 대화 제목은 너비를 유지하는 자리 표시자로 바꾸고, Antigravity가 앞으로 추가할 필드도 agy-powerline이 쓰기 전까지는 제외합니다. 로컬에서 다시 재생하려면:

```bash
cat ~/.agy-powerline/last-payload.json | npx agy-powerline render
```
