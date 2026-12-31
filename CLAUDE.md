> **2026-12-31 사용자 결정:** 핫딜 기능만 중지. 쿠팡 수집·캐시 복원·배너와 상품 노출은 다시 활성화하지 않는다. 뉴스·시장 속보 및 issues.json/시나리오랩은 유지. 아래 핫딜 설명은 과거 기능 이력이다.

# 뉴스실시간 — 한국 뉴스 실시간 인기(조회순) 사이트 + 핫딜 탭

네이버 뉴스의 공개 랭킹과 실제 댓글 수를 모아, 한국 뉴스를 **실시간 인기순으로 한 화면에서** 보는
로컬 웹사이트. 수집(collect.js) + 로컬 서버(server.js) + 화면(public/index.html) 세 조각으로 되어 있다.
2026-12-23에 **🔥 핫딜 랭킹(쿠팡 파트너스 골드박스) 탭**과 **★ 찜 탭**을 같은 화면에 통합했고,
2026-12-25에 **💸 돈·시장 속보 탭(`#market`)**을 더했다.
기본 화면은 핫딜 랭킹이고, 뉴스는 `#news`, 돈·시장 속보는 `#market`, 찜은 `#fav` 해시로 바로 열 수 있다(`#hotdeal` 도 핫딜).

## 목표
- 지금 한국에서 가장 많이 읽히는 기사를 한 화면에서 순위로 확인한다.
- 3분마다 자동 갱신되고, 직전 대비 순위 변동(▲▼/NEW)이 보인다.
- 분야·언론사·검색어로 걸러 볼 수 있다.

## 실행 방법
```
cd Desktop\클로드\뉴스실시간
node server.js
```
브라우저에서 http://localhost:5195 (서버가 시작할 때 LAN 주소도 같이 찍어 준다)

- 포트 변경: `set PORT=5300 && node server.js`
- 수집 주기 변경(분): `set INTERVAL_MIN=5 && node server.js`
- 수집만 1회: `node collect.js`

## 배포 대상 3곳 — 화면 파일은 하나다
`public/index.html` 이 데이터 출처를 스스로 찾는다.
`/api/news`(로컬 서버) → `news.json`(정적 호스팅) → `window.SNAPSHOT`(내장) 순으로 시도하고
모드에 따라 배지와 새로고침 버튼을 바꾼다. **화면을 고칠 때는 이 파일 하나만 고치면 된다.**

| 대상 | 빌드 | 결과 | 데이터 |
|------|------|------|--------|
| 로컬 서버 | 없음 | `public/index.html` 그대로 | 3분마다, 배지 `LIVE` |
| GitHub Pages | `node build-pages.js` | `site/` (11KB + JSON 348KB) | 약 10분 간격 워크플로(지연 가능), 배지 `자동 갱신` |
| 아티팩트 발행 | `node build-site.js` | `dist/news-ranking.html` (10MB) | 고정, 배지 `스냅샷` |

## 핫딜 탭 (2026-12-23 통합) — 지켜야 할 것
- **뉴스 0% 훼손**: 뉴스 마크업·CSS·`render()`·`collect.js`·`news.json` 스키마·30초 폴링은 그대로 둔다.
  변경은 뷰 탭(`#viewTabs`) + `#newsControls`/`#viewNews`/`#viewDeals`/`#viewFav` 컨테이너로 나눈 것뿐.
- **핫딜 격리**: `collect-coupang.js`는 시크릿 미등록·네트워크 오류·403/429에도 **exit 0** 으로 끝나고
  기존 `data/deals.json` 캐시를 유지한다. 워크플로 단계도 `continue-on-error: true`.
  `build-pages.js`는 `deals.json`이 없어도 `{updatedAt:null, count:0, disclosure, items:[]}`로 빌드한다.
- **호출 제한**: 골드박스 1회 호출, `data/deals.json`의 `updatedAt` 기준 `COUPANG_MIN_INTERVAL_MIN`(기본 180분,
  하한 60분) 안이면 캐시 재사용. **403/429는 재시도 금지**(시간당 30회 초과 시 24시간 정지, 3회 누적 시 계정 정지).
  기본 `COUPANG_SUB_ID`는 `news-ranking`.
- **가격 표기**: `dealPrice()` — 작은 `일반가` 라벨 + 가격, 그 아래 주황·레드 그라디언트 1줄 배지 `"와우"한 특가 확인 →`(카드 링크 안이라 클릭 시 상품 파트너스 링크로 이동). `dealsUI()`의 섹션 제목 바로 아래에 `일반가격보다 얼마나 싼지 확인하러 가볼까요??` 슬로건 한 줄(`.deal-wow-line`)을 둔다.
  공식 API(`productPrice`)에는 정가·할인율이 없으므로 **할인율(%) 숫자는 절대 표시하지 않는다**.
- **필수 고지 문구**: `이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.`
  → 핫딜 섹션 제목 바로 아래(카드 0개일 때도) + 페이지 하단 `.note` 맨 위. 지우지 말 것.
- **다이나믹배너**: `bannerSlot()` — 핫딜 그리드 **3번째 카드 아래**(`grid-column:1/-1`).
  쿠팡 파트너스 `trackingCode: AF2918695`, `template: carousel`, `subId: news-ranking`.
  PC `1040×84`(id 1031751) / 모바일(≤600px) `680×140`(id 1031752)을 `transform: scale()` 로 컨테이너 폭에 맞춰 축소한다.
  `g.js` 는 한 번만 로드하고, 배너 컨테이너·섹션 뼈대는 한 번만 만들어 DOM에 그대로 둔다(재렌더 시 카드 `.deal` 만 교체,
  배너 위치는 CSS `order` — 카드 0~2는 order 0~2, 배너 3, 나머지 카드 4+). `new PartnersCoupang.G({... container})` 로 이 자리에만 삽입.
  카드가 3개 미만이면 버튼은 숨김(`hidden`). 시나리오랩과 같은 배너 ID·추적 코드를 공유한다.
- **`[hidden]` CSS 함정**: `.filters`·`.tabs`처럼 `display:flex`인 요소는 UA의 `[hidden]{display:none}`을 덮어쓴다.
  그래서 CSS에 `[hidden]{display:none !important}`를 반드시 둔다(없으면 실브라우저에서 다른 뷰 필터가 안 숨는다).
- **시크릿**: `COUPANG_ACCESS_KEY`·`COUPANG_SECRET_KEY`(필수), `COUPANG_SUB_ID`(선택) — GitHub Secrets로만 읽는다.
  저장소 → Settings → Secrets and variables → Actions. 코드·로그·커밋에 절대 남기지 않는다.
- **워크플로 1개**: `update.yml`만 쓴다(`concurrency: pages` 경합 방지). 순서: 단위 테스트 → 캐시 복원 → 뉴스 → 핫딜 → 빌드 → 배포.
  `data/deals.json`은 `deals-cache-` 캐시로, `data/prev.json`은 `news-prev-` 캐시로 이어받는다.
- **`sections` 필드**: `build-pages.js`의 `news.json`에 `sections`를 포함한다(뉴스 UI의 분야 셀렉트 순서용).

## 💸 돈·시장 속보 탭 (2026-12-25, `feat/market-tab`) — 지켜야 할 것
- **격리**: `market-core.js`(순수 JS, require/fetch 없음)가 `data/news.json` 제목만 골라 `site/market.json` 을 만든다.
  `build-pages.js` 빌드 단계에서 매번 다시 만들고(실패해도 빈 구조로 계속), `server.js` 는 `/api/market` 을 그때그때 계산한다.
  **`.github/workflows/update.yml` 은 건드리지 않는다** — 기존 `collect.js` → `build-pages.js` 단계만으로 자동 반영.
  `collect.js`·`deals.json`·`news.json` 스키마는 그대로다(AI 토큰 0, 추가 수집 0).
- **분류(`classify`)**: 제목 키워드 점수(규칙당 1회 합산) → `주식`·`원자재`·`코인`·`환율·금리`, 2점 미만은 제외.
  부분 문자열 함정 주의: `민주주의`(주주)·`리플리`(리플)·`유가족`(유가)·`라이더`(이더)·`빙상장`(상장)·`계약금으로`(금으로)·
  `채권추심`·`증권신고서`·`대장주가`(주가) 같은 표현은 lookaround 로 막아 두었다. 새 키워드는 반드시 함정 테스트와 함께 추가.
  회사명(삼성전자·현대차 등)은 단독으로는 시장이 아니고 `STOCK_CONTEXT`(반토막·목표가·시총…)가 있을 때만 주식 +2.
- **군집화**: 글자 2-gram + 단어(2배)를 **IDF 가중 겹침 계수**로 비교(`titleSimilarity`), 임계값 `CLUSTER_THRESHOLD = 0.25`.
  단일 연결(union-find)만 쓴다 — 온라인 탐욕 병합은 순서에 따라 결과가 달라져 쓰지 않는다.
  `normalizeTitle` 이 대괄호 꼬리표·인용부호를 지우고 `삼전/삼전닉스→삼성전자`, `美 증시→뉴욕증시` 를 통일한다.
  **임계값을 0.20 아래로 내리면** `비트코인 산타 랠리` 가 `뉴욕 증시 산타 랠리`·`달러` 기사까지 줄줄이 묶인다(실데이터 973건 확인).
- **급상승 점수(`heatScore`)**: `10×언론사 수 + 최신 가중(18시간, 0~12) + 반응 가중(log10(댓글+1)×5, 최대 15)`.
  `pressCount` 는 서로 다른 `press` 수(같은 언론사 중복 제목은 1곳). `latestAt` 은 `time`("25분전")을 `updatedAt` 기준으로 환산,
  없으면 `firstSeen`.
- **화면**: `#market` 해시(기본 주소는 여전히 핫딜). `#viewMarket` 안에 분야 칩(`data-cat`, 전체는 `""`) + 정렬(`data-msort=hot|new`) + 안내 한 줄.
  카드 = 카테고리 배지 · `🔥 N곳 보도` · 상대 시각 · 대표 제목(원본 기사 링크) · 언론사·댓글 · `시나리오랩에서 차트 보기 →`(https://scenario-lab.pages.dev/).
  외부 문자열은 `el()`/`textContent` 로만, 기사 URL 은 `onlyHttp()` 로 검증.
  모바일 390px: `.viewtabs` 4개가 2줄로 감기고(`.vtab white-space:normal`, 라벨 `속보` 는 `.nw` nowrap), 칩 5개가 한 줄에 들어간다.
- **테스트**: `test/market.test.js` 17개(분류 함정·유사도·점수·군집화·마크업·배선). 전체 `node --test test/` = 36개.

## 📈 오늘의 이슈 종목 피드 (`public/issues.json`, 2026-12-27) — 지켜야 할 것
- 시나리오랩 내장 이슈 패널이 읽는 공개 피드: `https://asdqwe8511.github.io/news-ranking/issues.json` (ACAO `*`).
  원본은 `public/issues.json` 하나이고, `build-pages.js` 가 `site/issues.json` 으로 그대로 복사한다.
  **`update.yml`·`news.json`·`deals.json`·`market.json` 은 그대로** — 독립 파일이라 없거나 깨져도 경고만 남기고 빌드가 계속된다.
- 항목마다 `투자 권유 아님` 고지(`disclaimer`)와 `instrument`(탭·검색어·결과코드·verify)가 있어야 차트 전환이 된다.
  수치는 공개 보도·시나리오랩 차트(약 20분 지연)에서 확인한 값만 쓴다. `test/issues.test.js` 4개가 스키마를 검사(전체 40개).

## 🛒 검색형 쿠팡 비교 가이드 (`public/guides/`, 2026-12-29) — 지켜야 할 것
- 정적 HTML(JS 0): `public/guides/index.html`(허브) + `winter-care-guide.html` · `tissue-bulk-guide.html` · `coffee-snack-guide.html` + `guide.css`.
  `build-pages.js` 가 `site/guides/` 로 복사, `public/robots.txt`·`public/sitemap.xml` 도 `site/` 루트로 복사한다. 워크플로·`collect-coupang.js`·`deals.json` 스키마는 그대로다.
- 진입 링크는 `public/index.html` 헤더의 `.guide-btn`(`href="guides/"`) 1개뿐 — 뷰 탭 4개·다이나믹배너·필터는 건드리지 않는다.
- 상품·가격·이미지·URL 은 수집 데이터에서 확인된 값만 쓴다(없는 상품을 꾸며내지 않는다). 가격은 공식 API `productPrice` 의 **일반판매가**만 `일반판매가 ~원` 으로 표기하고 정가·할인율을 만들지 않는다.
- 모든 상품 링크는 `<a href="https://link.coupang.com/..." target="_blank" rel="nofollow sponsored noopener">`. 카드 이미지·버튼·비교표 버튼 모두 한 번의 탭으로 쿠팡으로 간다.
- 필수 고지 문구를 허브·모든 가이드의 상단(`.disclosure`)과 하단(`footer.bottom .disc`)에 둔다. 시나리오랩·X·커뮤니티 등 다른 채널 언급 금지.
- 각 가이드: 고유 title·description·canonical·OG/Twitter, `ItemList`+`FAQPage`+`BreadcrumbList` JSON-LD, 3줄 핵심 요약, 비교표(모바일 카드형), 상품별 추천/체크 기준, FAQ 3개. 허브는 `CollectionPage` JSON-LD + `#hotdeal` 배너.
- 테스트: `test/guides.test.js` 12개. 전체 `node --test test/` = 52개.

## 링크 미리보기 이미지 (og.png)
`node make-og.js` → 브라우저로 `http://localhost:5199` 접속 → `public/og.png` (1200×630) 생성 후 자동 종료.
카드 도안은 make-og.js 안의 캔버스 코드다. **스크린샷으로 만들지 말 것** — 창 크기와 DPI 때문에
정확한 1200×630 이 나오지 않는다. 카드에 실제 기사 제목을 넣지 말 것(PNG는 고정이라 금방 낡는다).
`index.html` 의 `og:image` 는 절대 주소여야 하며, 배포 주소가 바뀌면 같이 고쳐야 한다.

아티팩트만 썸네일을 base64로 내장한다. 발행 환경이 외부 호스트 요청을 전부 막기 때문이다.
Pages는 일반 웹사이트라 네이버 이미지를 그대로 링크해도 되므로 페이지가 가볍다.

## 데이터 소스와 한계 (중요 — 낙관적으로 포장하지 말 것)
- **언론사와 포털은 개별 기사의 절대 조회수를 공개하지 않는다.** 조회수 API는 존재하지 않는다.
- 그래서 이 사이트의 "조회순"은 다음을 결합한 **인기 추정치**다. 원본 조회수가 아니다.
  | 소스 | URL | 성격 |
  |------|-----|------|
  | 많이 본 뉴스 | `news.naver.com/main/ranking/popularDay.naver` | 조회수 기준 언론사별 TOP5 (euc-kr) |
  | 댓글 많은 뉴스 | `news.naver.com/main/ranking/popularMemo.naver` | 참여도 기준 (euc-kr) |
  | 분야별 최신 | `news.naver.com/section/100~105` | 큰 분야 6종 (utf-8) |
  | 세부 분야 | `news.naver.com/breakingnews/section/{sid1}/{sid2}` | 여행·요리·재테크 등 9종, 각 30건 |
  | 실제 댓글 수 | `apis.naver.com/commentBox/cbox/...` | **유일한 실측 수치**. Referer 헤더 필수 |
- 랭킹 페이지는 **언론사 안에서의 순위(1~5위)**라 언론사 규모가 반영되지 않는다.
  그래서 통합 순위는 아래 점수식으로 만든다.

### 인기점수(hotScore) 계산식 — collect.js
```
조회 랭킹 진입   (6 - 사내순위) × 4
댓글 랭킹 진입   (6 - 사내순위) × 2
누적 참여량      log10(댓글수 + 1) × 25
급상승           직전 수집 대비 댓글 증가분 × 1.5
신선도           최초 발견 후 180분 미만이면 (180 - 경과분) / 8
```
`data/prev.json`에 직전 스냅샷을 저장해 증감과 순위 변동을 계산한다. 이 파일을 지우면
모든 기사가 NEW로 표시되고 급상승 값이 0이 된다.

## 제약 (반드시 지킬 것)
- 스크립트는 Node.js로 작성한다. (이 PC에 Python 없음) — 외부 패키지 없이 내장 모듈만 사용 중.
- **외부 발행 없음.** 이 프로젝트는 읽기 전용 수집이다. 어디에도 게시하지 않는다.
- 수집 동시 요청은 15개로 제한한다. 그 이상 올리면 네이버가 차단할 수 있다.
- 순위를 "조회수"라고 단정해서 쓰지 않는다. UI 하단 안내 문구를 지우지 말 것.

## 검증 방법 (작업 후 Claude가 스스로 확인하는 법)
1. `node collect.js` 를 실제로 실행하고, 마지막 줄의 건수와 TOP5가 나오는지 본다.
   - 정상 기준: **800건 내외**, 랭킹 진입 550건 이상, 소요 5~15초.
   - 건수가 400 아래로 떨어지면 네이버가 HTML 구조를 바꾼 것이다. 파서를 다시 확인한다.
2. 서버를 띄우고 브라우저(`http://localhost:5190`)에서 DOM으로 확인한다. 스크린샷보다 JS 확인이 싸다:
   ```js
   document.querySelectorAll('.row').length          // 300이어야 함
   document.querySelector('#stat').textContent        // "OOO건 · N초 전 갱신"
   document.querySelector('#fPress').options.length   // 언론사 80개 내외
   ```
3. 탭 5개(실시간 인기/조회 랭킹순/댓글 많은순/급상승/최신)를 각각 클릭해 정렬이 바뀌는지 본다.
4. 섹션 필터와 검색어를 넣어 건수가 줄어드는지 본다.

## 실수 기록 (Claude가 실수할 때마다 규칙으로 누적)
- **`node server.js`는 collect.js를 require로 캐시한다.** collect.js를 고친 뒤 `/api/refresh`를
  불러도 옛 코드가 돈다. 수집 로직을 고쳤으면 **반드시 서버를 재시작**할 것.
- **미리보기 창에서 `loading="lazy"` 이미지는 안 뜬다.** 창이 렌더링되지 않으면 lazy 로딩이
  발동하지 않아 `naturalWidth`가 0이다. 이걸 이미지 버그로 오진하지 말 것.
  실제 로딩 여부는 `img.loading='eager'`로 바꿔 다시 src를 넣어 확인한다.
- **네이버 이미지는 외부 referer를 막는다.** `<img>`에 `referrerpolicy="no-referrer"` 필수.
- **네이버 HTML 안의 이미지 URL에는 `&#x3D;` 같은 엔티티가 남아 있다.** 그대로 쓰면 깨진다.
  `fixUrl()`로 디코딩할 것.
- **랭킹 페이지는 euc-kr, 섹션 페이지는 utf-8**이다. 인코딩을 섞으면 한글이 깨진다.
- **`popularDay.naver?sectionId=100`은 동작하지 않는다.** 파라미터가 무시되고 전체 랭킹이
  그대로 나온다. 섹션은 댓글 API 응답의 `templateId`(`default_politics` 등)에서 얻는다.
- **긴 파일은 bash 히어독으로 쓰지 말 것.** 이 환경에서 자주 깨진다. Write 도구를 쓴다.
- **포트 5190은 이 PC의 다른 프로그램이 쓴다.** 이 프로젝트는 5195를 쓴다. 새 포트를 잡기 전에
  `Get-NetTCPConnection -LocalPort <포트> -State Listen` 으로 비어 있는지 먼저 확인할 것.
- **`server.listen(PORT, '0.0.0.0')` 로 주소를 명시하지 말 것.** IPv4 전용이 되어 `::1`로 들어오는
  localhost 접속이 끊긴다. 주소를 생략하면 듀얼스택(`::`)으로 열려 localhost와 LAN이 모두 붙는다.
- **네이버 썸네일은 정해진 프리셋 크기만 리사이즈해 준다.** 유효: `nf70_70` `nf100_100`
  `nf160_109` `nf176_120` `nf220_150`. 목록에 없는 크기(`nf110_74` 등)를 넣으면 파라미터가
  무시되고 원본(수백 KB)이 내려와 용량이 수백 MB로 폭발한다. `build-site.js`에 60KB 상한이 있다.
- **방화벽 규칙 추가는 사용자가 직접 한다.** 시스템 보안 설정이므로 Claude가 바꾸지 않는다.
  대신 `allow-lan.ps1` 처럼 내용이 다 보이는 스크립트를 만들어 주고 관리자 권한으로 실행하게 한다.
- **방화벽 규칙의 `-Profile` 은 현재 네트워크 분류와 반드시 맞춰야 한다.** 이 PC의 Wi-Fi는
  `Public` 으로 잡혀 있었는데 `-Profile Private` 규칙을 안내해서 규칙이 생겨도 적용되지 않았다.
  안내 전에 `Get-NetConnectionProfile` 로 `NetworkCategory` 를 먼저 확인할 것.
- **GitHub Actions 예약 실행(cron)은 시각이 보장되지 않는다.** `*/15`로 뒀더니 2시간 반 동안
  한 번도 돌지 않았다(실행 이력 전부 푸시·수동이었다). 정각·5분 단위는 전 세계 작업이 몰려
  큐에서 밀리거나 건너뛴다. 어긋난 분(`3,13,23,...`)에 돌리고, **"N분마다 갱신된다"고 단정하지 말 것.**
  실제 갱신 여부는 사이트의 `news.json` 의 `updatedAt` 으로 확인한다.
- **입력창(input/select)의 font-size를 16px 미만으로 두지 말 것.** 모바일 브라우저는 16px 미만
  입력창을 탭하면 화면 전체를 확대하고 그대로 둔다. 사용자에게는 "기사가 확대축소된다"로 보인다.
  `maximum-scale`로 막지 말 것 — 사용자가 직접 하는 확대까지 막혀 접근성이 나빠진다.
- **연예·스포츠는 안정적으로 수집할 수 없다.** 네이버가 entertain / sports 도메인으로 분리했고,
  그 페이지는 JS로 그려져 HTML이 비어 있으며 api-gw API는 Referer·Origin을 갖춰도 전부 403이다.
  일반 랭킹에 섞여 들어온 기사만 댓글 API의 templateId 로 잡히므로 0건인 날도 있다.
  **두 분야를 지원한다고 단정해서 쓰지 말 것.**
- **직전 댓글수가 0이면 증가분으로 세지 말 것.** 0은 "댓글이 없었다"가 아니라 "아직 못 쟀다"인
  경우가 많다. 그대로 세면 측정 공백이 급상승으로 둔갑해, 댓글 124개짜리 기사가 1148개짜리를
  제치고 1위가 되는 일이 생긴다. 급상승 가산에는 상한도 둔다.
- **자기 LAN IP로 curl 해서 200이 나와도 외부 접속이 되는 게 아니다.** 윈도우는 자기 IP로 가는
  트래픽을 루프백으로 처리해 방화벽을 거치지 않는다. 외부 접속 확인은 실제 다른 기기로만 가능하다.
- **`[hidden]` 속성은 author CSS의 `display:flex`에 덮인다.** `.filters`·`.tabs`를 숨기려면
  `[hidden]{display:none !important}`가 CSS에 있어야 한다. jsdom 테스트는 레이아웃을 계산하지 않아 이 버그를 못 잡는다.
- **공개 저장소에 60일 커밋이 없으면 예약 워크플로가 `disabled_inactivity`로 꺼진다.**
  2026-10-29에 실제로 꺼져 약 8주간 배포가 멈췄다. cron 값을 바꾼 커밋이 재활성화 경로이며,
  머지 직후에는 Actions에서 워크플로 state가 `active`인지 확인한다. 이후에도 주기적 커밋이나 활성화 확인이 필요하다.
- **쿠팡 파트너스 API는 실패해도 재시도하지 않는다.** 403/429는 호출 제한 신호다. 재시도 대신 기존 캐시를 유지한다.
  `collect-coupang.js`는 어떤 실패에도 exit 0으로 빠져나와 뉴스 빌드·배포를 막지 않는다.
- **`node --test test/`로 단위 테스트를 돌린다.** 네트워크·시크릿 없이 52개 테스트가 오프라인으로 통과해야 한다(핫딜 15 · 배너 4 · 이슈 4 · 비교 가이드 12 · 돈·시장 속보 17).

## 진행 상황 로그
| 날짜 | 내용 |
|------|------|
| 2026-08-27 | 프로젝트 생성. 수집기·서버·UI 완성, 827건 수집 확인, 브라우저 검증 통과 |
| 2026-08-27 | 아티팩트 발행(스냅샷). 와이어 서비스 디자인 시도 → 롤백, `public/index.wire.html`에 보관 |
| 2026-08-30 | 분야 15종으로 세분화(재테크·부동산·여행·요리·건강·패션뷰티·자동차·리빙 추가). 급상승 점수 버그 수정 |
| 2026-08-27 | 휴대폰·타 PC 지원. 화면 1개가 3개 환경을 자동 감지하도록 변경, 포트 5195로 이동, GitHub Pages 워크플로 추가 |
| 2026-12-23 | 핫딜 탭 통합(feat/hotdeal-tab): 뷰 탭(뉴스/핫딜/찜), collect-coupang.js·deals.json, 180분 캐시, [hidden] 버그 수정, 워크플로에 테스트·핫딜 단계·cron 1분 이동 |
| 2026-12-23 | 기본 첫 화면을 🔥 핫딜 랭킹으로 변경: 뷰 탭 순서 핫딜→뉴스→찜, 해시 없으면 핫딜, `#news` 뉴스, `#hotdeal` 핫딜, `#fav` 찜 |
| 2026-12-23 | 쿠팡 다이나믹배너 삽입(AF2918695 · PC 1040×84 / 모바일 680×140): 자리표시자 제거, 반응형 스케일·재렌더 유지·g.js 1회 로드 |
| 2026-12-23 | 핫딜 카드 가격에 `일반판매가` 라벨 + `와우 할인 쿠팡에서 확인 →` CTA 추가(임의 할인율 숫자 없음) |
| 2026-12-23 | 와우특가 강조 카피 업그레이드: `일반가` 라벨 + 그라디언트 2줄 배지 `와우특가 🔥` / `"와우"하는 가격 →`, 섹션 제목 아래 `일반가격은 이렇지만, 와우특가는 "와우"하는 가격! 눌러서 더 싼 특가를 확인하세요.` 한 줄 |
| 2026-12-24 | 최종 카피 확정: 섹션 슬로건 `일반가격보다 얼마나 싼지 확인하러 가볼까요??`, 카드 배지 `"와우"한 특가 확인 →`(1줄) |
| 2026-12-24 | 슬로건·배지 글씨 확대: `.deal-wow-line` 19px(모바일 16px)·배경 칩+왼쪽 포인트 바, 카드 배지 13.5px(모바일 13px)·전체 폭 버튼형, `일반가` 가격 줄 16.5px(모바일 15.5px) |
| 2026-12-25 | **💸 돈·시장 속보 탭(`#market`)** 추가(feat/market-tab): `market-core.js` 분류·IDF 유사도 군집화·급상승 점수, `build-pages.js`→`site/market.json`, `server.js` `/api/market`, `build-site.js` 스냅샷, 테스트 17개 추가(총 36개) |
| 2026-12-27 | **📈 오늘의 이슈 종목 피드 `public/issues.json`** 추가(feat/issues-feed): 7종목 초기 데이터·투자 권유 아님 고지, `build-pages.js`→`site/issues.json` 복사, `test/issues.test.js` 4개(총 40개). 워크플로 미변경 |
| 2026-12-29 | **🛒 검색형 쿠팡 비교 가이드 `public/guides/`** 추가(feat/coupang-seo-guides): 허브 + 겨울 방한·생활필수품 대용량·커피 간편식 가이드 3편(각 7종, 정적 HTML·JSON-LD), `robots.txt`·`sitemap.xml`, index.html 헤더 `🛒 비교 가이드` 링크 1개, `test/guides.test.js` 12개(총 52개) |
