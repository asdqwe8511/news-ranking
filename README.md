# 실시간 뉴스 랭킹 · 돈·시장 속보

> **2026-12-31 운영 변경:** 쿠팡 핫딜 기능만 중지. 뉴스·돈/시장 속보 및 시나리오랩 이슈 종목 피드는 계속 운영합니다. 기본 주소와 예전 #hotdeal 주소는 뉴스로 이동합니다. 아래 핫딜 관련 설명은 복구용 과거 기록으로 남기며, 신규 수집·배너·상품 노출은 하지 않습니다.

한국 뉴스를 실시간 인기순으로 보는 사이트에 **쿠팡 골드박스 핫딜** 탭과 **💸 돈·시장 속보** 탭을 더한 통합 사이트.
네이버 뉴스의 공개 랭킹과 실제 댓글 수를 모아 통합 순위를 만들고, 쿠팡 파트너스 공식 API(골드박스)의
특가를 카드로 보여준다. 돈·시장 속보는 같은 뉴스 수집 결과에서 주식·원자재·코인·환율·금리 이슈를 골라
비슷한 사건끼리 묶고, 무료 차트 사이트 시나리오랩으로 바로 넘어가는 버튼을 붙인다.
외부 패키지 없이 Node.js 내장 모듈만 쓴다.

## 화면 구성

| 탭 | 내용 |
|----|------|
| 🔥 핫딜 랭킹 (기본) | 쿠팡 골드박스 상품 카드 · 추천순/낮은 가격순/높은 가격순 · 상품 검색 · 로켓배송만 |
| 📰 뉴스 랭킹 | 실시간 인기 / 조회 랭킹순 / 댓글 많은순 / 급상승 / 최신 + 분야·언론사·제목 검색 |
| 💸 돈·시장 속보 | 주식·원자재·코인·환율·금리 이슈 · 분야 칩(전체/주식/원자재/코인/환율·금리) · 🔥 급상승순/🕒 최신순 · 카드마다 `🔥 N곳 보도` 배지와 `시나리오랩에서 차트 보기 →` |
| ★ 찜 | ☆ 로 찜한 핫딜·뉴스를 브라우저(localStorage)에 모아 보기 |

- 진입 딥링크: 해시가 없는 기본 주소는 핫딜 랭킹, `#hotdeal` 도 핫딜, 뉴스는 `…/news-ranking/#news`, 시장 속보는 `…/news-ranking/#market`, 찜은 `…/news-ranking/#fav`.
- 핫딜 카드의 **3번째 상품 아래**에 쿠팡 **다이나믹배너**(쿠팡 파트너스 `trackingCode: AF2918695`, `template: carousel`)가 전체 폭으로 들어간다.
  PC는 `1040×84`(id 1031751), 모바일(600px 이하)은 `680×140`(id 1031752)을 컨테이너 폭에 맞춰 비율 유지하며 축소한다.
  배너 컨테이너는 한 번만 만들어 재렌더(정렬·필터·검색·탭 전환)에도 그대로 유지되며, `g.js` 는 한 번만 로드한다.
- 모든 외부 데이터(상품명·이미지 URL 등)는 `textContent` 와 화면 생성 헬퍼(`el()`)로만 그린다.
  핫딜 링크는 `http(s)` + 쿠팡 도메인만 통과하며 `rel="noopener noreferrer sponsored"` 를 쓴다.
- 아래 고지 문구는 핫딜 섹션(카드가 0개일 때도)과 페이지 하단에 항상 표시된다.
  > 이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.

## 💸 돈·시장 속보 탭 (2026-12-25)

- **AI 토큰 0개 · 추가 수집 0회**: 워크플로가 이미 모은 `data/news.json`(네이버 뉴스)을 그대로 쓴다.
  `build-pages.js` 가 빌드 단계에서 `market-core.js` 로 분류·군집화해 `site/market.json` 을 만든다. 워크플로 파일은 바꾸지 않았다.
- **분류 (`market-core.js` `classify`)**: 제목 키워드 점수로 `주식` · `원자재` · `코인` · `환율·금리` 중 하나로 나눈다. 2점 미만·시장과 무관한 기사는 뺀다.
  회사명(삼성전자 등)은 주가 흐름 표현(반토막·목표가·시총…)이 함께 있을 때만 주식으로 본다.
- **군집화 (`buildMarketData`)**: 제목의 글자 2-gram·단어를 IDF 가중으로 비교해 유사도 0.25 이상인 기사를 단일 연결로 묶는다
  (`산타랠리`↔`산타 랠리`, `삼전`→`삼성전자`, `美 증시`→`뉴욕증시` 같은 표기 차이는 정규화).
- **급상승 점수 (`heatScore`)**: `10 × 언론사 수 + 최신 가중(18시간 동안 0~12점) + 반응 가중(log10(댓글+1)×5, 최대 15점)`.
  같은 언론사가 같은 제목을 여러 번 보내도 1곳으로 센다. `🔥 N곳 보도` = 서로 다른 언론사 수.
- 카드의 차트 버튼은 `https://scenario-lab.pages.dev/` 로 새 창 이동한다(`rel="noopener noreferrer"`).
- 데이터 출처: `/api/market`(로컬 서버, `data/news.json` 에서 그때그때 계산) → `market.json`(Pages) → `window.MARKET_SNAPSHOT`(아티팩트).
  실패해도 빈 구조로 두고 다른 탭은 그대로 동작한다.

## 📈 오늘의 이슈 종목 피드 (`issues.json`, 2026-12-27)

- 시나리오랩(`https://scenario-lab.pages.dev/`)에 내장되는 **이슈 종목 분석 패널**이 읽는 공개 읽기 전용 JSON이다.
  주소: `https://asdqwe8511.github.io/news-ranking/issues.json` (GitHub Pages · `access-control-allow-origin: *`).
- 원본은 **`public/issues.json`** 하나다. `build-pages.js` 가 빌드 때 `site/issues.json` 으로 그대로 복사한다.
  `news.json`·`deals.json`·`market.json` 과 완전히 독립 파일이고, **`.github/workflows/update.yml` 은 바꾸지 않았다**.
  (`issues.json` 이 없거나 깨져도 경고만 남기고 나머지 빌드·배포는 그대로 진행한다.)
- 내용: 최근 5일간 실제로 검증해 작성한 이슈 종목(종목명·티커·현재가·핵심 이슈·지지/저항/손절·진입/목표·RSI·패턴·리스크 메모)과
  `투자 권유 아님 · 참고용` 고지. 모든 수치는 공개 보도와 시나리오랩 차트 지표(약 20분 지연) 기준이며 추정치를 지어내지 않는다.
  항목마다 `instrument`(시장 탭·검색어·결과코드)를 두어 패널의 `차트 보기` 클릭이 시나리오랩 차트 전환으로 이어진다.
- 갱신 방법: `public/issues.json` 의 `items` 맨 앞에 새 종목을 추가하고 `updatedAt` 을 바꿔 main 에 커밋 → 워크플로가 자동 재배포(10분 이내).
  `node --test test/` 의 `test/issues.test.js` 가 스키마·필수 값을 검사한다(전체 40개).

## 🛒 검색형 쿠팡 비교 가이드 (`guides/`, 2026-12-29)

- 정적 SEO 페이지: `public/guides/index.html`(허브) + 가이드 3편(`winter-care-guide.html` · `tissue-bulk-guide.html` · `coffee-snack-guide.html`) + 공용 `guide.css`.
  JS 없이 전문이 HTML 에 들어 있어 검색엔진이 바로 크롤링한다. `build-pages.js` 가 `site/guides/` 로 그대로 복사하고,
  `public/robots.txt` · `public/sitemap.xml` 도 `site/` 루트로 복사한다(복사 실패해도 나머지 빌드·배포는 계속).
- 진입: `public/index.html` 헤더의 작은 `🛒 비교 가이드` 링크(`guides/`) 1개. 허브에서 `../#hotdeal` 로 실시간 핫딜 랭킹 연결.
- 상품·가격·이미지·링크는 2026-12-28~29 수집 데이터(live `deals.json` 27건 + 골드박스 12-28 26건)에서 확인된 것만 쓴다. 없는 상품은 넣지 않는다.
- 가격은 공식 API `productPrice`만 **`일반판매가 ~원`** 으로 표시한다. 정가·할인율을 추측해서 적지 않는다.
- 모든 상품 링크는 `<a href="https://link.coupang.com/..." target="_blank" rel="nofollow sponsored noopener">` — 한 번 눌러 바로 쿠팡으로 이동.
- 필수 고지(`이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받을 수 있습니다.`)를 허브·모든 가이드의 상단과 하단 footer 에 둔다.
- 허브·가이드에는 시나리오랩·X·커뮤니티 등 다른 채널을 언급하지 않는다.
- 테스트: `test/guides.test.js` 12개(메타·고지 2회·링크 속성·일반판매가·JSON-LD·금지어·빌드 복사·sitemap). 전체 52개.

## 어디서 볼 수 있나

| 환경 | 주소 | 데이터 |
|------|------|--------|
| GitHub Pages | `https://asdqwe8511.github.io/news-ranking/` | 워크플로가 주기적으로 갱신(PC 꺼져 있어도 동작, 지연될 수 있음) |
| 이 PC | `http://localhost:5195` | 3분마다 자동 수집 + 수동 새로고침 |
| 같은 Wi-Fi의 휴대폰·다른 PC | `http://<이 PC의 LAN IP>:5195` | 위와 동일 |

화면 파일(`public/index.html`)은 **하나**이고, 데이터 출처를 스스로 찾는다.
`/api/news`·`/api/deals`·`/api/market`(로컬 서버) → `news.json`·`deals.json`·`market.json`(정적 호스팅) → `window.SNAPSHOT`·`window.MARKET_SNAPSHOT`(내장) 순으로
시도하고 모드에 맞춰 배지와 새로고침 버튼 표시를 바꾼다.

## 로컬 실행

```
node server.js
```

- 포트 변경: `set PORT=5300 && node server.js`
- 수집 주기(분): `set INTERVAL_MIN=5 && node server.js`
- 수집만 1회: `node collect.js` · `node collect-coupang.js`
- 테스트: `node --test test/` (오프라인 단위 테스트 52개 — 핫딜 15 · 배너 4 · 이슈 4 · 비교 가이드 12 · 돈·시장 속보 17)

휴대폰에서 붙으려면 방화벽에서 포트를 한 번 열어야 한다 (관리자 PowerShell):

```
New-NetFirewallRule -DisplayName "뉴스실시간 5195" -Direction Inbound -Protocol TCP -LocalPort 5195 -Action Allow -Profile Private
```

## 구성

| 파일 | 역할 |
|------|------|
| `collect.js` | 네이버 수집 → `data/news.json` |
| `collect-coupang.js` | 쿠팡 파트너스 골드박스 API(HMAC-SHA256 서명) → `data/deals.json` (3시간 캐시) |
| `market-core.js` | 💸 돈·시장 속보: 뉴스 제목 분류(주식/원자재/코인/환율·금리) · 유사 이슈 군집화 · 급상승 점수 (순수 JS, AI 토큰 0) |
| `test/coupang.test.js` | HMAC 서명 · 캐싱 · 403 시 캐시 유지 검증 (`node --test test/`) |
| `test/market.test.js` | 시장 분류 · 군집화 · 급상승 점수 · `#market` 화면·배선 검증 |
| `server.js` | 로컬 서버 + 주기 수집 + JSON API (`/api/news`, `/api/deals`, `/api/market`, `/api/status`, `/api/refresh`) |
| `public/index.html` | 화면 (세 환경 공용, 핫딜/뉴스/돈·시장 속보/찜 탭) |
| `build-pages.js` | → `site/` (GitHub Pages 배포용: index.html + news.json + deals.json + market.json + issues.json + og.png) |
| `public/issues.json` | 📈 오늘의 이슈 종목 공개 피드 원본(시나리오랩 내장 패널이 읽음) |
| `build-site.js` | → `dist/news-ranking.html` (썸네일까지 내장한 단독 파일) |
| `.github/workflows/update.yml` | 예약 수집(뉴스 → 핫딜 → 빌드) 후 Pages 배포. 워크플로는 이 파일 하나뿐 |

## 쿠팡 파트너스 Secrets 등록 (재형 님이 직접)

**저장소 → Settings → Secrets and variables → Actions → New repository secret**

| Name | 필수 | 값 |
|------|------|-----|
| `COUPANG_ACCESS_KEY` | ✅ | 쿠팡 파트너스 Open API Access Key |
| `COUPANG_SECRET_KEY` | ✅ | 쿠팡 파트너스 Open API Secret Key |
| `COUPANG_SUB_ID` | 선택 | 파트너스 채널ID(추적ID). 비워 두면 `news-ranking` 사용 |

시크릿은 **GitHub Actions Secrets(환경변수)에서만 읽는다.** 코드·저장소에 하드코딩하지 않는다.
등록 전에도 사이트는 정상 동작하며, 핫딜 탭에 "핫딜 데이터를 준비 중입니다" 안내만 보인다.
등록 후 Actions 탭에서 `뉴스·핫딜 수집 및 배포` → **Run workflow** 1회 실행하면 바로 채워진다.

## 쿠팡 API 호출 제한 · 무중단 안전장치 (중요)

쿠팡 파트너스 Open API는 시간당 30회 초과 시 24시간 정지, 3회 누적 시 계정 정지 위험이 있다. 그래서:

- **`collect-coupang.js` 는 `data/deals.json` 의 `updatedAt` 을 보고 `COUPANG_MIN_INTERVAL_MIN`(기본 180분, 최소 60분) 이내면
  API 를 부르지 않고 캐시를 재사용**한다. → 실제 쿠팡 API 호출은 약 3시간에 1회.
- 골드박스 목록은 하루 1회(오전 7:30 KST) 갱신되므로 3시간 캐시로 충분하다. 호출은 골드박스 1회뿐이다.
- **403 / 429 / 오류 응답은 재시도하지 않고 즉시 중단**하며 기존 `data/deals.json` 캐시를 유지한다.
- 시크릿 미등록·네트워크 오류·빈 응답에도 스크립트는 **exit 0** 으로 끝나고, 워크플로 단계도 `continue-on-error: true` 다.
  뉴스 수집·빌드·배포는 절대 막히지 않는다.
- `build-pages.js` 는 `data/deals.json` 이 없어도 `{updatedAt:null, count:0, disclosure, items:[]}` 로 빌드한다.
- Actions 러너는 매번 새로 뜨므로 `data/prev.json`·`data/deals.json` 을 `actions/cache` 로 이어받는다.

| 환경변수 | 기본값 | 설명 |
|----------|--------|------|
| `COUPANG_ACCESS_KEY` | — | (Secret) Access Key. 없으면 건너뜀 |
| `COUPANG_SECRET_KEY` | — | (Secret) Secret Key. 없으면 건너뜀 |
| `COUPANG_SUB_ID` | `news-ranking` | 파트너스 채널ID(추적ID) |
| `COUPANG_MIN_INTERVAL_MIN` | `180` | 캐시 유효 시간(분). 60 미만은 60으로 올림 |
| `COUPANG_FORCE` | — | `1` 이면 캐시 무시(수동 갱신용, 반복 실행 주의) |

## 순위는 조회수가 아니다

국내 언론사와 포털은 개별 기사의 **절대 조회수를 공개하지 않는다.** 조회수 API는 없다.
이 사이트의 뉴스 순위는 다음을 결합한 **인기 추정치**이며, 실측 수치는 댓글 수뿐이다.

| 소스 | 성격 |
|------|------|
| 네이버 "많이 본 뉴스" | 조회수 기준 언론사별 상위 5건 |
| 네이버 "댓글 많은 뉴스" | 참여도 기준 |
| 분야별 최신 기사 | 커버리지 확보 |
| 댓글 API (cbox) | **유일한 실측 수치** |

핫딜은 쿠팡 파트너스 공식 API 골드박스에서 가져오며, 가격·구성은 수집 시점 기준으로 실제 판매가와 다를 수 있다.
점수식은 `collect.js` 하단과 `CLAUDE.md`에 적어 두었다.
