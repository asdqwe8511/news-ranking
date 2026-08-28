# 실시간 뉴스 랭킹

한국 뉴스를 실시간 인기순으로 보는 사이트. 네이버 뉴스의 공개 랭킹과 실제 댓글 수를 모아
통합 순위를 만든다. 외부 패키지 없이 Node.js 내장 모듈만 쓴다.

## 어디서 볼 수 있나

| 환경 | 주소 | 데이터 |
|------|------|--------|
| GitHub Pages | 저장소 설정의 Pages 주소 | 약 10분 간격 목표 (PC 꺼져 있어도 동작, 지연될 수 있음) |
| 이 PC | `http://localhost:5195` | 3분마다 자동 수집 + 수동 새로고침 |
| 같은 Wi-Fi의 휴대폰·다른 PC | `http://<이 PC의 LAN IP>:5195` | 위와 동일 |

화면 파일(`public/index.html`)은 **하나**이고, 데이터 출처를 스스로 찾는다.
`/api/news`(로컬 서버) → `news.json`(정적 호스팅) → `window.SNAPSHOT`(내장) 순으로 시도하고
모드에 맞춰 배지와 새로고침 버튼 표시를 바꾼다.

## 로컬 실행

```
node server.js
```

- 포트 변경: `set PORT=5300 && node server.js`
- 수집 주기(분): `set INTERVAL_MIN=5 && node server.js`
- 수집만 1회: `node collect.js`

휴대폰에서 붙으려면 방화벽에서 포트를 한 번 열어야 한다 (관리자 PowerShell):

```
New-NetFirewallRule -DisplayName "뉴스실시간 5195" -Direction Inbound -Protocol TCP -LocalPort 5195 -Action Allow -Profile Private
```

## 구성

| 파일 | 역할 |
|------|------|
| `collect.js` | 네이버 수집 → `data/news.json` |
| `server.js` | 로컬 서버 + 주기 수집 + JSON API |
| `public/index.html` | 화면 (세 환경 공용) |
| `build-pages.js` | → `site/` (GitHub Pages 배포용, 가볍다) |
| `build-site.js` | → `dist/news-ranking.html` (썸네일까지 내장한 단독 파일) |
| `.github/workflows/update.yml` | 약 10분 간격으로 수집 후 Pages 배포 |

## 순위는 조회수가 아니다

국내 언론사와 포털은 개별 기사의 **절대 조회수를 공개하지 않는다.** 조회수 API는 없다.
이 사이트의 순위는 다음을 결합한 **인기 추정치**이며, 실측 수치는 댓글 수뿐이다.

| 소스 | 성격 |
|------|------|
| 네이버 "많이 본 뉴스" | 조회수 기준 언론사별 상위 5건 |
| 네이버 "댓글 많은 뉴스" | 참여도 기준 |
| 분야별 최신 기사 | 커버리지 확보 |
| 댓글 API (cbox) | **유일한 실측 수치** |

점수식은 `collect.js` 하단과 `CLAUDE.md`에 적어 두었다.
