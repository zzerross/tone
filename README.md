# Tone Map for Ampero II

Hotone Ampero II(펌웨어 1.4.0)의 앰프, 드라이브, 캐비닛 모델을 성향 지도에 올리고, 시그널 체인을 짜서 시작 세팅을 받아 보는 웹 도구입니다. 빌드 없이 정적 파일만으로 돌아갑니다.

## 기능

- **성향 지도**: 앰프 51대(모델 93개를 원본 앰프 기준으로 묶음), 드라이브·부스트 44개, 캐비닛/IR 80개.
  - 앰프: 밝기 × 헤드룸
  - 드라이브: 밝기 × 게인
  - 캐비닛: 밝기 × 저음
  - 점 색깔은 미드 성향(스쿱드, 플랫, 미드 강조)입니다. 미드, 종류, 텔레·스트랫 추천으로 거르고 이름으로 검색할 수 있습니다.
- **체인 빌더**: 기타와 픽업 포지션, 페달 2개, 앰프, 캐비닛, 목표 게인, 원하는 미드를 고르면 아래를 보여 줍니다.
  - 주파수 밸런스: 체인 합계와 추천 EQ 적용 후
  - 예상 게인 단계
  - 블록별 추천 시작 노브 값(해당 모델에 실제로 있는 노브만)
  - 경고와 팁
- **기타별 추천**: American Ultra II Telecaster, American Series Stratocaster(2005)의 픽업 포지션별 성향을 반영합니다.

## 로컬에서 실행

`fetch`로 JSON을 읽기 때문에 파일을 직접 열면 동작하지 않습니다. 로컬 서버로 여세요.

```sh
python3 -m http.server 8000
# http://localhost:8000
```

## 테스트

```sh
npm test   # node 20 이상, 의존성 없음
python3 scripts/screenshot.py   # 로컬 서버(8000)를 띄운 상태에서, Playwright로 데스크톱/모바일 스크린샷
```

Claude Code로 작업할 때의 규칙과 맥락은 `CLAUDE.md`에 있습니다.

## GitHub Pages 배포

저장소 Settings → Pages → Build and deployment에서 Source를 `Deploy from a branch`, Branch를 `main` / `/ (root)`로 설정하세요. 몇 분 뒤 `https://zzerross.github.io/tone/`에 열립니다.

## 구조

```
index.html        화면 뼈대 (탭: 성향 지도 / 체인 빌더)
css/style.css     스타일 (라이트/다크)
js/app.js         데이터 로드, 탭 라우팅
js/map.js         성향 지도와 목록, 필터
js/chain.js       체인 빌더 화면
js/tone.js        톤 계산 모델 (DOM 없는 순수 함수)
js/util.js        공용 함수
data/*.json       앰프, 드라이브, 캐비닛, 기타 데이터
tests/            node:test 테스트
```

## 데이터 필드

| 필드 | 뜻 |
|---|---|
| `bright` | 밝기 1(어두움)~5(밝음) |
| `mid` | `s` 스쿱드, `f` 플랫, `m` 미드 강조 |
| `headroom` | 앰프 헤드룸 1(빨리 깨짐)~5(클린 유지) |
| `gain` | 앰프: 1 클린, 2 크런치, 3 하이게인 · 드라이브: 1~5 |
| `tight` | 드라이브가 저음을 조이는 정도 0~2 |
| `low` | 캐비닛 저음 1~5 (크기, 오픈 백이면 1 낮춤) |
| `tele`, `strat` | 궁합 0 비추천, 1 조정하면 좋음, 2 잘 맞음 |
| `knobs` | Ampero II에서 해당 모델의 노브 이름 |

모델 이름, 원본 장비, 노브 목록은 Hotone 문서에서 옮겼습니다. 성향 값과 궁합, 추천 노브 값은 원본 장비의 일반적인 평판을 바탕으로 한 **주관적 추정**이며 측정값이 아닙니다. 들어 보고 다르면 JSON을 고쳐 주세요. `js/tone.js`의 계산식도 같은 휴리스틱입니다.

## 다음에 해 볼 것

- 모듈레이션, 딜레이, 리버브 블록 추가
- 체인을 프리셋처럼 저장하고 링크로 공유
- 실제로 들어 본 결과로 성향 값 보정
