# 실시간 뉴스 랭킹 · 핫딜 랭킹

한국 뉴스를 실시간 인기순으로 보는 사이트에 **쿠팡 골드박스 핫딜** 탭을 더한 통합 사이트.
네이버 뉴스의 공개 랭킹과 실제 댓글 수를 모아 통합 순위를 만들고, 쿠팡 파트너스 공식 API(골드박스)의
특가를 카드로 보여준다. 외부 패키지 없이 Node.js 내장 모듈만 쓴다.

## 화면 구성

| 탭 | 내용 |
|----|------|
| 🔥 핫딜 랭킹 (기본) | 쿠팡 골드박스 상품 카드 · 추천순/낮은 가격순/높은 가격순 · 상품 검색 · 로켓배송만 |
| 📰 뉴스 랭킹 | 실시간 인기 / 조회 랭킹순 / 댓글 많은순 / 급상승 / 최신 + 분야·언론사·제목 검색 |
| ★ 찜 | ☆ 로 찜한 핫딜·뉴스를 브라우저(localStorage)에 모아 보기 |

- 진입 딥링크: 해시가 없는 기본 주소는 핫딜 랭킹, `#hotdeal` 도 핫딜, 뉴스는 `…/news-ranking/#news`, 찜은 `…/news-ranking/#fav`.
- 핫딜 카드의 **3번째 상품 아래**에 쿠팡 **다이나믹배너**(쿠팡 파트너스 `trackingCode: AF2918695`, `template: carousel`)가 전체 폭으로 들어간다.
  PC는 `1040×84`(id 1031751), 모바일(600px 이하)은 `680×140`(id 1031752)을 컨테이너 폭에 맞춰 비율 유지하며 축소한다.
  배너 컨테이너는 한 번만 만들어 재렌더(정렬·필터·검색·탭 전환)에도 그대로 유지되며, `g.js` 는 한 번만 로드한다.
- 모든 외부 데이터(상품명·이미지 URL 등)는 `textContent` 와 화면 생성 헬퍼(`el()`)로만 그린다.
  핫딜 링크는 `http(s)` + 쿠팡 도메인만 통과하며 `rel="noopener noreferrer sponsored"` 를 쓴다.
- 아래 고지 문구는 핫딜 섹션(카드가 0개일 때도)과 페이지 하단에 항상 표시된다.
  > 이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.

## 어디서 볼 수 있나

| 환경 | 주소 | 데이터 |
|------|------|--------|
| GitHub Pages | `https://asdqwe8511.github.io/news-ranking/` | 워크플로가 주기적으로 갱신(PC 꺼져 있어도 동작, 지연될 수 있음) |
| 이 PC | `http://localhost:5195` | 3분마다 자동 수집 + 수동 새로고침 |
| 같은 Wi-Fi의 휴대폰·다른 PC | `http://<이 PC의 LAN IP>:5195` | 위와 동일 |

화면 파일(`public/index.html`)은 **하나**이고, 데이터 출처를 스스로 찾는다.
`/api/news`·`/api/deals`(로컬 서버) → `news.json`·`deals.json`(정적 호스팅) → `window.SNAPSHOT`(내장) 순으로
시도하고 모드에 맞춰 배지와 새로고침 버튼 표시를 바꾼다.

## 로컬 실행

```
node server.js
```

- 포트 변경: `set PORT=5300 && node server.js`
- 수집 주기(분): `set INTERVAL_MIN=5 && node server.js`
- 수집만 1회: `node collect.js` · `node collect-coupang.js`
- 테스트: `node --test test/` (핫딜 수집기 오프라인 단위 테스트 15개)

휴대폰에서 붙으려면 방화벽에서 포트를 한 번 열어야 한다 (관리자 PowerShell):

```
New-NetFirewallRule -DisplayName "뉴스실시간 5195" -Direction Inbound -Protocol TCP -LocalPort 5195 -Action Allow -Profile Private
```

## 구성

| 파일 | 역할 |
|------|------|
| `collect.js` | 네이버 수집 → `data/news.json` |
| `collect-coupang.js` | 쿠팡 파트너스 골드박스 API(HMAC-SHA256 서명) → `data/deals.json` (3시간 캐시) |
| `test/coupang.test.js` | HMAC 서명 · 캐싱 · 403 시 캐시 유지 검증 (`node --test test/`) |
| `server.js` | 로컬 서버 + 주기 수집 + JSON API (`/api/news`, `/api/deals`, `/api/status`, `/api/refresh`) |
| `public/index.html` | 화면 (세 환경 공용, 뉴스/핫딜/찜 탭) |
| `build-pages.js` | → `site/` (GitHub Pages 배포용: index.html + news.json + deals.json + og.png) |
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
