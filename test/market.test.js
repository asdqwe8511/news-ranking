// market-core.js · 💸 돈·시장 속보 탭 검증 (외부 패키지 없음: node --test)
// 실행: node --test test/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const core = require('../market-core');
const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const ROOT = path.join(__dirname, '..');

// ── 분류 ─────────────────────────────────────────────────────────────
test('classify: 주식·원자재·코인·환율·금리 제목을 분류한다', () => {
  assert.equal(core.classify('국민연금, 내년 국내주식 상한 낮춘다…28.8%→26.8% 추산'), '주식');
  assert.equal(core.classify('내년 코스피 최대 \'9000\' 간다...주요 증권사 전망 발표'), '주식');
  assert.equal(core.classify('뉴욕 증시 3대 지수 상승 마감...\'산타 랠리\' 시작'), '주식');
  assert.equal(core.classify('한 돈 100만원 넘던 금값 \'뚝\'…한은은 왜 13년 만에 금 사들였나'), '원자재');
  assert.equal(core.classify('국제유가 급등…WTI 배럴당 80달러 돌파'), '원자재');
  assert.equal(core.classify('비트코인 ‘산타 랠리’ 기대난… 사상 첫 2년 연속 연간 하락 눈앞'), '코인');
  assert.equal(core.classify('올해 달러 7.9% 뛰었다…4년만 최대 상승률 눈앞'), '환율·금리');
  assert.equal(core.classify('금리 계속 올린다는데…2019년 \'Fed 피벗\' 재연되나'), '환율·금리');
});

test('classify: 시장과 무관한 제목·부분 문자열 함정은 null', () => {
  const no = [
    '이 대통령 “공공기관 독립성, 소재지와 무관...국가균형발전 동참해야”',       // 공공기관 이전 (시장 아님)
    '한은 이전 논란…李대통령 “독립성, 소재지 따라 결정되는 것 아냐” vs 노조',    // ‘한은’만으로는 시장 아님
    '‘민주주의는 그런 게 아닙니다’‥국회까지 8천5백 ‘과잠 행렬’',                 // ‘민주주의’ 안의 ‘주주’
    '거짓말이 진짜가 됐다…가짜 인생에 빠지는 ‘리플리 증후군’',                    // ‘리플리’ 안의 ‘리플’
    '서해 피격 수사 ‘위법’이라는 미래위에 피해자측 “유가족 능멸하는 반인권적 행위“', // ‘유가족’ 안의 ‘유가’
    '라이더에 갑질 논란 청담아파트, 대안 거론된 배달로봇도 부결',                 // ‘라이더’ 안의 ‘이더’
    '아내 몰래 전세 재계약금 투자…반도체 ‘3배 레버리지’ 넣었다 반토막',           // ‘계약금 투자’
    '올해 사랑받은 카드 살펴보니…고물가 속 ‘생활비·맞춤형 혜택’ 인기',           // ‘고물가’만으로는 시장 아님
    '‘세금 논란’ 차은우 “사실상 활동 불가능”…소속사 증권신고서 논란',             // 증권신고서
    '‘尹 파면 8대 0 설득’ 문형배 고발 사건, 서울중수청 반부패수사3과 배당',       // 법원 ‘배당’
    '‘채권추심 수수료 체계 손질해야…채무조정 실적도 반영을’ [CEO&스토리]',        // 채권추심
    '재건축 대장주가 더 빠졌다…은마 30억, 잠실주공5단지 40억 붕괴',              // ‘대장주가’ 안의 ‘주가’
    '창원서 성탄절 행사 다채…빙상장 산타·쇼트트랙 시범경기 등',                   // ‘빙상장’ 안의 ‘상장’
  ];
  for (const t of no) assert.equal(core.classify(t), null, t);
});

test('classify: 회사명 단독은 시장 이슈가 아니고, 주가 흐름 표현과 함께일 때만 주식', () => {
  assert.equal(core.classify('현대차 中 반격 카드…\'기름도 넣는 전기차\' 판매 승인'), null);
  assert.equal(core.classify('삼성·LG, 가전 구독 총비용 공개 압박…판매 전략 바뀌나'), null);
  assert.equal(core.classify('“산타는 언제쯤 올까”…고점 대비 반토막 난 삼성전자·SK하이닉스'), '주식');
});

test('classify: 두 분야가 섞이면 점수가 큰 쪽 (연준·금리인상 = 환율·금리)', () => {
  assert.equal(core.classify('“내년 증시 큰 변동성 예상… 연준 2, 3차례 금리인상은 사실상 예고”'), '환율·금리');
});

// ── 제목 정리·유사도 ─────────────────────────────────────────────────
test('normalizeTitle: HTML 엔티티·대괄호 꼬리표·인용부호를 걷어내고 줄임말을 통일한다', () => {
  assert.equal(core.decodeEntities('&#x27;산타랠리&#x27; &#8943;'), '\'산타랠리\' ⋯');
  assert.equal(core.normalizeTitle('[단독] ‘삼전 주주환원 아쉽다’…유안타證 “23조 자사주”'),
    '삼성전자 주주환원 아쉽다 유안타證 23조 자사주');
  assert.equal(core.normalizeTitle('뉴욕 증시 3대 지수 상승'), core.normalizeTitle('뉴욕증시 3대 지수 상승'));
  assert.equal(core.normalizeTitle('美 증시 반등'), '뉴욕증시 반등');
});

test('titleSimilarity: 같은 사건 제목은 높고, 다른 사건 제목은 낮다', () => {
  const corpus = [
    '국민연금, 내년 국내주식 허용범위 축소…상한 24.8%',
    '국민연금, 내년 국내주식 상한 낮춘다…28.8%→26.8% 추산',
    '국민연금, 내년 국내주식 운용 재량 축소…최대 26.8%까지 보유 가능',
    '국민연금, 국내주식 투자 비중 허용범위 축소… 환헤지는 1년 연장',
    '한 돈 100만원 넘던 금값 \'뚝\'…한은은 왜 13년 만에 금 사들였나',
    '비트코인 ‘산타 랠리’ 기대난… 사상 첫 2년 연속 연간 하락 눈앞',
    '뉴욕 증시 3대 지수 상승 마감...\'산타 랠리\' 시작',
    '내년 코스피 최대 \'9000\' 간다...주요 증권사 전망 발표',
    '“코스피 4600 언저리가 바닥 아닐까…문제는 앞으로 반년”',
  ];
  const idf = core.buildIdf(corpus);
  const sim = (a, b) => core.titleSimilarity(a, b, idf);
  // 같은 사건 (국민연금 국내주식 비중)
  assert.ok(sim(corpus[0], corpus[1]) >= core.CLUSTER_THRESHOLD);
  assert.ok(sim(corpus[1], corpus[2]) >= core.CLUSTER_THRESHOLD);
  assert.ok(sim(corpus[0], corpus[3]) >= core.CLUSTER_THRESHOLD);
  // 다른 사건
  assert.ok(sim(corpus[0], corpus[4]) < core.CLUSTER_THRESHOLD);   // 국민연금 vs 금값
  assert.ok(sim(corpus[6], corpus[5]) < core.CLUSTER_THRESHOLD);   // 뉴욕증시 산타랠리 vs 비트코인 산타랠리
  assert.ok(sim(corpus[7], corpus[8]) < core.CLUSTER_THRESHOLD);   // 코스피 9000 vs 코스피 4600
  // 같은 제목은 1
  assert.equal(sim(corpus[0], corpus[0]), 1);
});

// ── 시각 ─────────────────────────────────────────────────────────────
test('parseTimeLabel: 네이버 상대 시각을 수집 시각 기준 타임스탬프로 바꾼다', () => {
  const now = Date.parse('2026-12-25T00:00:00.000Z');
  assert.equal(core.parseTimeLabel('25분전', now), now - 25 * 60000);
  assert.equal(core.parseTimeLabel('1시간전', now), now - 3600000);
  assert.equal(core.parseTimeLabel('1일전', now), now - 86400000);
  assert.equal(core.parseTimeLabel('', now), null);
  assert.equal(core.parseTimeLabel('어제', now), null);
});

test('itemTimeMs: time 문자열 → firstSeen → 수집 시각 순으로 쓴다', () => {
  const now = Date.parse('2026-12-25T00:00:00.000Z');
  assert.equal(core.itemTimeMs({ time: '10분전', firstSeen: 1 }, now), now - 600000);
  assert.equal(core.itemTimeMs({ time: '', firstSeen: now - 5000 }, now), now - 5000);
  assert.equal(core.itemTimeMs({}, now), now);
});

// ── 급상승 점수 ───────────────────────────────────────────────────────
test('heatScore: 언론사 수 > 최신성 > 댓글 반응 순으로 가중한다', () => {
  assert.ok(core.heatScore(5, 0, 0) > core.heatScore(2, 0, 5000));      // 언론사 수가 가장 큰 신호
  assert.ok(core.heatScore(3, 0, 0) > core.heatScore(3, 12, 0));       // 최신일수록 높다
  assert.ok(core.heatScore(2, 0, 500) > core.heatScore(2, 0, 0));      // 댓글이 많을수록 높다
  assert.equal(core.heatScore(0, 0, 0), 12);                            // 최신 보너스만
  assert.ok(core.heatScore(9, 0, 999999) <= 9 * 10 + 12 + 15);         // 반응 가중 상한
});

// ── 군집화 (실데이터와 같은 모양의 고정 표본) ─────────────────────────
const NOW = Date.parse('2026-12-25T00:00:00.000Z');
const art = (o) => Object.assign({ section: '경제', time: '', commentCount: 0, hotScore: 0, firstSeen: NOW - 3600000, image: '' }, o);
const NEWS = {
  updatedAt: new Date(NOW).toISOString(),
  items: [
    art({ url: 'https://n.news.naver.com/article/656/0001', title: '국민연금, 내년 국내주식 허용범위 축소…상한 24.8%', press: '대전일보', time: '30분전', commentCount: 20, hotScore: 40 }),
    art({ url: 'https://n.news.naver.com/article/656/0001', title: '국민연금, 내년 국내주식 허용범위 축소…상한 24.8%', press: '대전일보', time: '30분전', commentCount: 20, hotScore: 35 }), // 같은 언론사 중복
    art({ url: 'https://n.news.naver.com/article/138/0002', title: '국민연금, 내년 국내주식 상한 낮춘다…28.8%→26.8% 추산', press: '비즈워치', time: '2시간전', commentCount: 10, hotScore: 30 }),
    art({ url: 'https://n.news.naver.com/article/123/0003', title: '국민연금, 내년 국내주식 운용 재량 축소…최대 26.8%까지 보유 가능', press: '조세일보', time: '3시간전', commentCount: 5, hotScore: 20 }),
    art({ url: 'https://n.news.naver.com/article/417/0004', title: '국민연금, 국내주식 투자 비중 허용범위 축소… 환헤지는 1년 연장', press: '조선비즈', time: '1시간전', commentCount: 8, hotScore: 25 }),
    art({ url: 'https://n.news.naver.com/article/023/0005', title: '올해 달러 7.9% 뛰었다…4년만 최대 상승률 눈앞', press: '연합뉴스', time: '20분전', commentCount: 2, hotScore: 18, section: '재테크' }),
    art({ url: 'https://n.news.naver.com/article/215/0006', title: '달러, 올해 얼마나 올랐길래...4년만 최대 상승률 전망', press: '한국경제TV', time: '40분전', commentCount: 1, hotScore: 12, section: '재테크' }),
    art({ url: 'https://n.news.naver.com/article/123/0007', title: '비트코인 ‘산타 랠리’ 기대난… 사상 첫 2년 연속 연간 하락 눈앞', press: '조선비즈', time: '4시간전', commentCount: 3, hotScore: 15 }),
    art({ url: 'https://n.news.naver.com/article/024/0008', title: '한 돈 100만원 넘던 금값 \'뚝\'…한은은 왜 13년 만에 금 사들였나', press: '뉴시스', time: '5시간전', commentCount: 4, hotScore: 16 }),
    art({ url: 'https://n.news.naver.com/article/449/0009', title: '뉴욕 증시 3대 지수 상승 마감...\'산타 랠리\' 시작', press: 'YTN', time: '1시간전', commentCount: 7, hotScore: 28, section: '세계' }),
    art({ url: 'https://n.news.naver.com/article/001/0010', title: '이 대통령 “공공기관 독립성, 소재지와 무관...국가균형발전 동참해야”', press: 'KBS', time: '10분전', commentCount: 50, hotScore: 60, section: '정치' }),
    art({ url: '', title: 'javascript:alert(1) 같은 위험 링크가 붙은 코스피 급등 종목', press: '테스트', time: '1시간전', commentCount: 0, hotScore: 1 }),
  ],
};

test('buildMarketData: 같은 사건을 묶어 언론사 수를 세고, 시장과 무관한 기사는 뺀다', () => {
  const d = core.buildMarketData(NEWS);
  assert.equal(d.updatedAt, NEWS.updatedAt);
  assert.equal(d.totalNews, NEWS.items.length);
  assert.deepEqual(d.categories, ['주식', '원자재', '코인', '환율·금리']);
  assert.equal(d.scenarioLabUrl, 'https://scenario-lab.pages.dev/');

  // 국민연금 이슈: 기사 5건(중복 1 포함), 서로 다른 언론사 4곳
  const pension = d.issues.find(i => i.title.startsWith('국민연금'));
  assert.ok(pension, '국민연금 이슈가 있어야 한다');
  assert.equal(pension.category, '주식');
  assert.equal(pension.pressCount, 4);
  assert.equal(pension.articleCount, 5);
  assert.deepEqual([...pension.presses].sort(), ['대전일보', '비즈워치', '조선비즈', '조세일보'].sort());
  assert.equal(pension.latestAt, new Date(NOW - 30 * 60000).toISOString());
  assert.ok(pension.heatScore >= 40);

  // 달러 이슈: 2곳 묶임
  const dollar = d.issues.find(i => i.category === '환율·금리');
  assert.equal(dollar.pressCount, 2);
  assert.equal(dollar.latestAt, new Date(NOW - 20 * 60000).toISOString());

  // 코인·원자재는 따로 (산타랠리라는 말이 겹쳐도 뉴욕증시와 안 묶임)
  const coin = d.issues.filter(i => i.category === '코인');
  assert.equal(coin.length, 1);
  assert.equal(coin[0].pressCount, 1);
  const raw = d.issues.filter(i => i.category === '원자재');
  assert.equal(raw.length, 1);
  const ny = d.issues.find(i => i.title.includes('뉴욕 증시'));
  assert.equal(ny.pressCount, 1);

  // 정치 기사는 빠진다
  assert.equal(d.issues.some(i => i.title.includes('공공기관')), false);

  // 집계
  assert.equal(d.issueCount, d.issues.length);
  assert.equal(d.issueCount, 6);
  assert.equal(d.marketItemCount, 11);
  assert.deepEqual(d.counts, { '주식': 3, '원자재': 1, '코인': 1, '환율·금리': 1, '전체': 6, '기사': 11 });

  // 정렬: 급상승 점수 내림차순
  for (let i = 1; i < d.issues.length; i++) assert.ok(d.issues[i - 1].heatScore >= d.issues[i].heatScore);

  // 위험한 URL(javascript:)은 카드 링크로 쓰지 않는다
  const risky = d.issues.find(i => i.title.startsWith('javascript'));
  assert.equal(risky.url, '');
  // 모든 이슈가 화면에 필요한 필드를 갖춘다
  for (const i of d.issues) {
    for (const k of ['category', 'title', 'url', 'pressCount', 'presses', 'latestAt', 'heatScore', 'articles']) assert.ok(k in i, k);
    assert.ok(Array.isArray(i.presses) && i.presses.length >= 1);
    assert.ok(!Number.isNaN(Date.parse(i.latestAt)));
  }
});

test('buildMarketData: 빈 입력·깨진 입력에도 죽지 않는다', () => {
  const a = core.buildMarketData(null);
  assert.equal(a.issueCount, 0);
  assert.deepEqual(a.issues, []);
  const b = core.buildMarketData({ updatedAt: new Date(NOW).toISOString(), items: [null, {}, { title: '' }] });
  assert.equal(b.issueCount, 0);
  assert.equal(b.counts['전체'], 0);
});

test('market-core.js: 순수 JS — 네트워크·파일·외부 패키지를 쓰지 않는다 (AI 토큰 0)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'market-core.js'), 'utf8');
  assert.equal(/\brequire\s*\(/.test(src), false);
  assert.equal(/\bfetch\s*\(/.test(src), false);
  assert.equal(/https?:\/\/(?!scenario-lab\.pages\.dev)/.test(src), false);
  assert.equal(/process\.env/.test(src), false);
});

// ── 빌드·서버 배선 ────────────────────────────────────────────────────
test('build-pages.js 가 site/market.json 을 만들고, server.js 가 /api/market 을 제공한다', () => {
  const bp = fs.readFileSync(path.join(ROOT, 'build-pages.js'), 'utf8');
  assert.match(bp, /require\('\.\/market-core'\)/);
  assert.match(bp, /marketCore\.buildMarketData\(/);
  assert.match(bp, /path\.join\(SITE, 'market\.json'\), JSON\.stringify\(marketPayload\)/);
  const sv = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.match(sv, /p === '\/api\/market'/);
  assert.match(sv, /marketCore\.buildMarketData\(/);
  // 워크플로는 건드리지 않는다 (기존 단계만으로 market.json 이 만들어져야 한다)
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'update.yml'), 'utf8');
  assert.equal(wf.includes('market'), false);
});

// ── 화면 (public/index.html) ──────────────────────────────────────────
test('#market 탭 마크업: 뷰 탭·필터 칩·정렬·안내 문구·카드 요소가 있다', () => {
  assert.match(html, /data-view="market"[^>]*>💸 돈·시장 <span class="nw">속보<\/span><\/button>/);
  assert.ok(html.includes('data-cat=""'));
  for (const c of ['주식', '원자재', '코인', '환율·금리']) assert.ok(html.includes('data-cat="' + c + '"'), c);
  assert.ok(html.includes('data-msort="hot">🔥 급상승순<'));
  assert.ok(html.includes('data-msort="new">🕒 최신순<'));
  assert.ok(html.includes('AI 토큰 0원 · RSS 자동 수집 (추후 1~5분 초고속 알림·관심 종목 푸시 확장 예정)'));
  assert.ok(html.includes("'시나리오랩에서 차트 보기 →'"));
  assert.ok(html.includes("const SCENARIO_LAB_URL = 'https://scenario-lab.pages.dev/'"));
  assert.ok(html.includes("'🔥 ' + pressCount + '곳 보도'"));
  assert.ok(html.includes("itemEl") === false);   // 오타성 잔재 없음
  assert.ok(html.includes('id="viewMarket" hidden'));
  assert.ok(html.includes('id="marketList"'));
});

test('해시 라우팅: 기본은 뉴스, #market·#fav 유지, 이전 핫딜 링크는 뉴스', () => {
  assert.match(html, /if \(h === '#news'\) return 'news';/);
  assert.match(html, /if \(h === '#market'\) return 'market';/);
  assert.match(html, /if \(h === '#fav'\) return 'fav';/);
  assert.match(html, /const h = v === 'fav' \? '#fav' : v === 'market' \? '#market' : '#news';/);
  assert.match(html, /\$\('#viewMarket'\)\.hidden = v !== 'market';/);
});

test('시장 데이터 출처: 서버(/api/market) → 정적(market.json) → 스냅샷 순, 실패해도 빈 구조', () => {
  assert.match(html, /const MARKET_SOURCES = \[\['server', '\/api\/market'\], \['pages', 'market\.json'\]\];/);
  assert.match(html, /window\.MARKET_SNAPSHOT/);
  assert.match(html, /MARKET = \(await fetchMarket\(\)\) \|\| \{ updatedAt: null, marketItemCount: 0, issueCount: 0, counts: \{\}, issues: \[\] \};/);
});

test('핫딜 탭과 수집·배너 진입은 중지되고 뉴스와 찜은 유지', () => {
  assert.ok(!html.includes('data-view="deals"'));
  assert.ok(html.includes('data-view="news"'));
  assert.ok(html.includes('id="viewDeals" hidden'));
  assert.ok(html.includes('id="dealFilters" hidden'));
  assert.ok(!html.includes('await fetchDeals()'));
  assert.match(html, /function viewFromHash\(h\)\{[\s\S]*?return 'news';/);
  assert.match(html, /function renderDeals\(\)\{\s*return;/);
  assert.match(html, /favs\.filter\(f => f\.type === 'news'\)/);
});
