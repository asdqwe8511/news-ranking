# 뉴스실시간 — 한국 뉴스 실시간 인기(조회순) 사이트 + 핫딜 탭

네이버 뉴스의 공개 랭킹과 실제 댓글 수를 모아, 한국 뉴스를 **실시간 인기순으로 한 화면에서** 보는
로컬 웹사이트. 수집(collect.js) + 로컬 서버(server.js) + 화면(public/index.html) 세 조각으로 되어 있다.
2026-12-23에 **🔥 핫딜 랭킹(쿠팡 파트너스 골드박스) 탭**과 **★ 찜 탭**을 같은 화면에 통합했다.
기본 화면은 핫딜 랭킹이고, 뉴스는 `#news` 해시로 바로 열 수 있다(`#hotdeal` 은 핫딜, `#fav` 는 찜).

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
- **`node --test test/`로 핫딜 수집기 단위 테스트를 돌린다.** 네트워크·시크릿 없이 15개 테스트가 오프라인으로 통과해야 한다.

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
