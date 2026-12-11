# CLAUDE.md

Hotone Ampero II(펌웨어 1.4.0)용 웹 톤 메이킹 도구다. 성향 지도와 시그널 체인 빌더가 있다. 사용자와는 **한국어**로 대화한다. UI는 **영어가 기본**이고 헤더의 EN/한국어 스위치로 한국어를 고를 수 있다(localStorage "tone.lang"). 문구를 추가하면 두 언어를 모두 넣는다.

- 배포: GitHub Pages, `main` 브랜치 루트 → https://zzerross.github.io/tone/
- 사용자는 주로 휴대폰으로 확인한다. 모바일(390px) 화면이 1순위다.

## 사용자의 장비

- 메인: Fender American Ultra II Telecaster (Ultra II Noiseless Vintage Tele, 알니코 5)
- 서브: Fender American Series Stratocaster 2005 (Z5 시리얼, 알니코 5 싱글 3개, 조금 더 감은 브릿지, 노로드 톤)
- 멀티이펙터: Hotone Ampero II

추천과 궁합(`tele`, `strat`)은 이 두 기타를 기준으로 판단한다.

## 원칙

- **빌드 없는 정적 HTML/JS.** 프레임워크, 번들러, npm 의존성을 넣지 않는다. ES 모듈을 `<script type="module">`로 바로 쓴다. 외부 리소스는 Google Fonts만 쓴다(Archivo, Nanum Pen Script, Noto Sans KR).
- **데이터와 로직을 분리한다.** 장비 정보는 `data/*.json`, 계산은 `js/tone.js`(DOM 없는 순수 함수), 화면은 `js/map.js`·`js/chain.js`에 둔다.
- **출처를 구분한다.** 모델 이름, 원본 장비, 노브 목록(`knobs`), 앰프의 `gain`(Clean/Drive/Hi Gain 분류)은 Hotone의 *Ampero II Effect List (Firmware V1.4.0)* PDF에서 옮긴 사실이다. `bright`, `mid`, `headroom`, 드라이브의 `gain`, `tight`, `low`, `tele`, `strat`와 추천 노브 값은 원본 장비의 평판을 바탕으로 한 **주관적 추정**이다. UI와 문서에서 이 구분을 지운다거나 측정값처럼 쓰지 않는다.
- 노브 추천은 해당 모델의 `knobs`에 있는 노브만 낸다. Ampero II 노브는 단위(dB, Hz 등) 표기가 없으면 0~100이고, 기본값은 대개 50(12시, 중립)이다(사용자 확인. Effect List 54쪽의 "set to 50 to keep neutral"도 같은 뜻). 화면에는 단위 없는 값을 `%`로 표시한다.
- **문구는 `js/i18n.js`의 `DICT.en`/`DICT.ko`에.** HTML 정적 문구는 `data-i18n`(텍스트)·`data-i18n-aria`(aria-label) 속성으로 넣는다. `js/tone.js`는 문자열 대신 키를 돌려준다(노브 메모 `n.*`, 값 `v.*`, 경고·팁 `adv.*`, 게인 단계 `sat.*`).
- 데이터의 설명 문구(`note`, `desc`, `speaker`, 일부 `real`, 기타의 `role`·`spec`·`tip`·포지션 이름)는 `{ "en": ..., "ko": ... }` 객체이고 화면에선 `tx()`로 고른다. 모델 이름·노브 이름은 영어 문자열 그대로.
- 라이트/다크 테마 모두 읽혀야 한다. CSS 변수는 `css/style.css`의 `:root`에 있다.

## 구조

```
index.html        뼈대. 탭 2개: #map 성향 지도, #chain 체인 빌더 (hash 라우팅)
css/style.css     전체 스타일
js/app.js         JSON 로드, 탭 라우팅, 언어·스타일 전환, 지도 → 체인 연결
js/i18n.js        lang, setLang, t(key, vars), tx(값), DICT(en/ko)
js/map.js         인터랙티브 지도. 전체 보기: 패밀리 아이콘(멤버 평균 위치, 겹치지 않게 밀어냄, 아래 점 = 멤버 미드 색).
                  아이콘을 누르면 축이 그 패밀리 범위로 확대되는 애니메이션과 함께 모델별 점+이름. 라벨은 후보 자리 점수화 +
                  반복 보정으로 배치하고, 붐비면 아이콘을 밀어내거나 점선 지시선을 단다.
                  상단 미드 성향 칩은 해당 성향만 남김. 아래 목록은 패밀리별로 묶임
                  지도 탭은 앰프 Clean / Drive / High gain(`amp1~3`, gain 1~3) · Pedals · Cabs(Guitar Cab S·L) · IRs(Celestion IR).
                  앰프 3탭은 amps.json을, Cabs와 IRs는 cabs.json을 `CATS.*.src`·`pick`으로 나눠 쓰고 패밀리·아이콘을 공유한다
js/icons.js       패밀리 아이콘(SVG 조각, 48×48 기준). 일반적인 형태만: 실제 제품 로고·상표·캐릭터는 그리지 않는다
js/chain.js       체인 빌더 폼과 결과 패널. 상태는 localStorage "tone.chain.v1"
js/tone.js        profile / gainPlan / ampSettings / pedalSettings / cabSettings / advice / buildChain / recommendCabs
js/util.js        esc, 라벨 상수, localStorage 래퍼, namQuery/namLink(앰프·페달 세부 정보의 "NAM 캡처 찾기": 원본 장비 이름으로
                  `site:tone3000.com` Google 검색. TONE3000 자체 검색 URL은 확인 못 해서 안 씀. 링크일 뿐 리소스를 불러오진 않음)
data/amps.json    69개. 원본 앰프의 게인 단계(Clean/Drive/Lead) 하나 = 1항목. 같은 단계의 변형(+, Jump, V/M, B/S 등)과
                  AMP·PRE AMP 중복은 channels로 묶음. 베이스 앰프 5개와 Power Amp는 넣지 않음
                  (예: Dumbell ODS 1은 클린, ODS 2는 드라이브로 따로. 단계가 다른 채널을 한 항목에 묶지 않는다)
data/drives.json  44개. type: boost | od | dist | fuzz (베이스용 드라이브는 제외)
data/cabs.json    meta.terms: 캐비닛·IR 이름 용어 풀이(`cabs`/`irs`, Effect List 기준, `m`은 이름에 거는 정규식). 세부 정보의 "이름 풀이"와
                  지도 아래 접는 용어 목록에 쓰임. 용어의 `snd`(소리 성향)는 일반 평판이라 **추정**이고 화면에 "소리*"로 구분해 표시. 80개. Guitar Cab S 30, Guitar Cab L 30, Celestion IR 20. estimated=true면 스피커 추정
                  Bass Cab 8, Acoustic IR 10, User IR 1~50은 사용자 결정으로 넣지 않음
data/guitars.json 기타 2대와 픽업 포지션별 low/mid/high/out (계산엔 평균을 쓰고, 포지션별 값은 경고에 씀)
tests/            node:test
```

JSON 파일이 원본이다. 생성 스크립트는 없으니 직접 고친다. 모든 JSON은 `{ "meta": {...}, "items": [...] }` 모양이다.

### 데이터 필드

| 필드 | 값 |
|---|---|
| `id` | 이름에서 만든 slug. 파일 안에서 고유해야 함 |
| `bright` | 1 어두움 ~ 5 밝음 |
| `mid` | `s` 스쿱드, `f` 플랫, `m` 미드 강조 |
| `headroom` | 앰프. 1 빨리 깨짐 ~ 5 클린 유지 |
| `gain` | 앰프는 Ampero의 AMP 분류를 그대로 따름(사실): 1 Clean / 2 Drive / 3 Hi Gain. Effect List의 소제목 기준이고 기기(펌웨어 1.5.1) 목록과 같음. 드라이브 페달은 1~5 주관적 추정 |
| `tight` | 드라이브가 저음을 조이는 정도 0~2 |
| `low` | 캐비닛 저음 1~5 (크기 기준, 오픈 백이면 1 낮춤) |
| `tele`, `strat` | 0 비추천, 1 조정하면 좋음, 2 잘 맞음 |
| `knobs` | Ampero II 문서상의 노브 이름. 주 채널 기준 |
| `stock` | 앰프. 원본 앰프와 보통 함께 쓰이던 캐비닛을 가장 가까운 Ampero 모델 id로(첫 번째가 대표). 짝은 널리 알려진 구성, 모델 선택은 우리 판단. 확실하지 않은 앰프(JC-120, Hiwatt, Trainwreck 등 9대)는 비워 둠 |
| `pdf` | 앰프. Effect List 설명을 요약한 `{en, ko}`(사실). 세부 정보에 "Effect List 설명"으로, 우리 `note`는 "우리 메모(추정)"로 따로 표시 |
| `family` | 패밀리 id. 각 JSON의 `meta.families`(`{id, en, ko}`, 순서 = 목록 순서)에 정의. 앰프는 계보, 드라이브는 회로 계열, 캐비닛은 스피커 계열(미표기는 브랜드)로 묶음. 이것도 주관적 분류 |

픽업 포지션: 사용자는 한 세팅으로 모든 포지션을 고르게 쓴다. 그래서 체인 빌더에는 포지션 선택이 없고, `buildChain`과 `recommendCabs`는 기타를 **모든 포지션의 평균**(`avgPos`)으로 계산한다. 포지션별 위험은 경고로만 알린다: 가장 밝은 포지션(브릿지)이 남은 고음 +1.5를 넘으면 `teleBridgeHigh`/`bridgeHigh`, 가장 저음이 많은 포지션(넥)이 하이게인에서 저음 +1.5를 넘으면 `neckMud`.

캐비닛/IR 추천(`recommendCabs`, 체인 빌더): ① 원래 짝(`stock[0]`) ② 균형 · 캐비닛 ③ 균형 · IR. 균형은 기타(전체 포지션 평균)+페달+앰프의 저·중·고 합에 캐비닛을 더해 목표(미드는 원하는 성향, 고음 0, 저음은 하이게인이면 0.6 아니면 0)와의 거리가 가장 작은 것. 하이게인 목표에선 오픈 백에 벌점, 동점이면 원래 짝과 같은 스피커 패밀리를 조금 우대. 화면에서 원래 짝(사실에 가까움)과 균형(추정)을 따로 표시한다.

지도 방향: **왼쪽 = 어두움, 아래 = 무거움**(찌그러짐·게인·저음이 많은 쪽). 앰프는 헤드룸이라 Clean이 위(값 5가 위), 드라이브(게인)와 캐비닛(저음)은 값 5가 아래다(`CATS.*.flip`, `sy`/`iy`가 처리). 데이터 값은 그대로 1~5.
지도 색: 스쿱드 `--s` 파랑, 플랫 `--f` 회색, 미드 강조 `--m` 주황.
배경 워시: 왼쪽 아래(어둡고 무거운 쪽: 앰프 Dark · Breaks up, 드라이브 Dark · High gain, 캐비닛 Dark · Full)로 갈수록 짙다. 라이트는 `--ink`, 다크는 검정으로 짙어지고(`--wx0`, `--wx1`, `--wy`), 농도는 `--wash`. 모든 스타일이 같은 방향을 따른다. SVG 그라데이션은 데이터 값 1과 5에 고정(`userSpaceOnUse`)돼 확대하면 그 구간 색만 보인다. 세부 정보·목록의 점 미터(`.pips`)는 잉크색.

### 스타일

`<html data-style>`로 고른다: `field`(기본, 필드 노트: 종이 바탕에 잉크 한 색, 이름은 손글씨 Nanum Pen Script, 항목 이름은 대문자 세리프, 필터는 체크박스, 점선 구분) | `modern`(흰 바탕, Archivo). 헤더의 스위치, localStorage "tone.style", `index.html` 머리의 인라인 스크립트가 첫 페인트 전에 적용한다. CSS 기본 규칙이 modern이고 `[data-style=field]` 블록이 덮어쓴다. 새 스타일은 `[data-style=이름]` 블록과 버튼, `style.이름` 문구(en/ko)를 추가하면 된다. 스타일 하나를 더하면 확인할 화면이 그만큼 늘어나니 꼭 필요할 때만.

- 지도 라벨은 `--map-font`(글꼴)와 `--map-fs`(크기 배율)로 재고 그리므로 스타일마다 정한다.
- `--duo:1`이면 아이콘을 `#duo` 필터로 잉크 한 색(`--ink`↔`--card`)에 찍는다. 색은 페이지에서 읽어 오므로 다크 모드도 따라간다.
- 잉크 한 색 스타일에서 미드 성향은 점의 클래스(`v-s`, `v-f`, `v-m`)로 채움을 바꿔 구분한다: 스쿱드 빈 원, 플랫 연한 점, 미드 강조 진한 점.

## 개발과 확인

```sh
python3 -m http.server 8000      # file://로 열면 fetch가 실패한다
npm test                         # node --test tests/*.test.mjs, 의존성 없음
python3 scripts/screenshot.py    # 서버가 8000에서 떠 있을 때. Playwright가 있으면 데스크톱/모바일 스크린샷
```

- 로직(`js/tone.js`)을 바꾸면 테스트를 추가하거나 고친다.
- UI를 바꾸면 390px와 1280px에서 확인한다. 가로 스크롤(`scrollWidth`가 뷰포트보다 큼)이 생기면 안 된다.
- 값은 텍스트로 넣는다. HTML 문자열에 데이터를 넣을 땐 `esc()`를 거친다.

## 커밋

- 메시지는 영어 명령형 제목 한 줄 + 필요하면 본문.
- 사용자 혼자 보는 사이트라 큰 변경이나 데이터 대량 수정도 main에 바로 push한다(사용자 지시). 브랜치·PR은 사용자가 원할 때만.

## 다음 할 일 (사용자 요청 후보)

- 모듈레이션, 딜레이, 리버브 블록 추가
- 체인을 프리셋처럼 저장하고 링크로 공유 (hash는 `#map`, `#chain`만 쓰고 있음)
- 실제로 들어 본 결과로 성향 값 보정
