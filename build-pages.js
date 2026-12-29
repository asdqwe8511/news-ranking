// public/index.html + data/*.json -> site/  (GitHub Pages 정적 배포용)
//
// Pages는 일반 웹사이트라 화면이 같은 폴더의 news.json · deals.json 을 주기적으로 다시 읽는다.
// 워크플로(.github/workflows/update.yml)가 collect.js → collect-coupang.js → 이 스크립트 순으로 돌린다.
// 데이터 파일이 없어도(예: 시크릿 없는 첫 빌드) 빈 구조로 빌드해서 배포가 깨지지 않게 한다.
'use strict';
const fs = require('fs');
const path = require('path');
const marketCore = require('./market-core');

const TPL = path.join(__dirname, 'public', 'index.html');
const NEWS = path.join(__dirname, 'data', 'news.json');
const DEALS = path.join(__dirname, 'data', 'deals.json');
const SITE = path.join(__dirname, 'site');

const DISCLOSURE = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return null; }
}

const d = readJson(NEWS);
const deals = readJson(DEALS);

let newsPayload;
if (d && Array.isArray(d.items)) {
  // 화면이 쓰지 않는 필드를 덜어내 전송량을 줄인다 (oid/aid/rankScore/sections 등)
  const items = d.items.map(i => ({
    url: i.url, title: i.title, press: i.press, section: i.section, time: i.time,
    image: i.image, commentCount: i.commentCount, viewRank: i.viewRank,
    hotScore: i.hotScore, deltaComment: i.deltaComment,
    rankDelta: i.rankDelta, isNew: i.isNew, firstSeen: i.firstSeen,
  }));
  newsPayload = { updatedAt: d.updatedAt, count: d.count, presses: d.presses || [], sections: d.sections || [], items };
} else {
  console.warn('  ! data/news.json 이 없습니다. 빈 뉴스 데이터로 빌드합니다 (collect.js 를 먼저 실행하세요).');
  newsPayload = { updatedAt: null, count: 0, presses: [], sections: [], items: [] };
}

let dealsPayload;
if (deals && Array.isArray(deals.items)) {
  const items = deals.items.map(i => ({
    productId: String(i.productId), name: i.name, price: i.price, image: i.image, url: i.url,
    isRocket: !!i.isRocket, isFreeShipping: !!i.isFreeShipping, category: i.category || '',
  }));
  dealsPayload = {
    updatedAt: deals.updatedAt || null,
    count: items.length,
    disclosure: DISCLOSURE,
    items,
  };
} else {
  console.log('  · data/deals.json 이 아직 없습니다 (시크릿 미등록 또는 첫 수집 전). 빈 핫딜 데이터로 빌드합니다.');
  dealsPayload = { updatedAt: null, count: 0, disclosure: DISCLOSURE, items: [] };
}

// 💸 돈·시장 속보: news.json 에서 주식·원자재·코인·환율·금리 이슈를 골라 비슷한 사건을 묶는다.
// market-core.js 는 순수 JS(AI 토큰 0 · 외부 요청 0)라 워크플로 변경 없이 이 빌드 단계에서 매번 다시 만든다.
// 실패해도 뉴스·핫딜 빌드와 배포는 그대로 진행한다.
let marketPayload;
try {
  marketPayload = marketCore.buildMarketData(d && Array.isArray(d.items) ? d : { updatedAt: null, items: [] });
} catch (e) {
  console.warn('  ! 시장 속보 생성 실패 — 빈 데이터로 빌드합니다: ' + e.message);
  marketPayload = {
    updatedAt: (d && d.updatedAt) || null, totalNews: 0, marketItemCount: 0, issueCount: 0,
    categories: marketCore.CATEGORIES.slice(), counts: {}, scenarioLabUrl: marketCore.SCENARIO_LAB_URL, issues: [],
  };
}

fs.mkdirSync(SITE, { recursive: true });
fs.copyFileSync(TPL, path.join(SITE, 'index.html'));

const og = path.join(__dirname, 'public', 'og.png');
if (fs.existsSync(og)) fs.copyFileSync(og, path.join(SITE, 'og.png'));
if (fs.existsSync(path.join(__dirname, 'public', 'og.svg'))) {
  fs.copyFileSync(path.join(__dirname, 'public', 'og.svg'), path.join(SITE, 'og.svg'));
}

fs.writeFileSync(path.join(SITE, 'news.json'), JSON.stringify(newsPayload));
fs.writeFileSync(path.join(SITE, 'deals.json'), JSON.stringify(dealsPayload));
fs.writeFileSync(path.join(SITE, 'market.json'), JSON.stringify(marketPayload));
fs.writeFileSync(path.join(SITE, '.nojekyll'), '');

// 📈 오늘의 이슈 종목: public/issues.json 을 site/issues.json 으로 그대로 복사한다.
// 시나리오랩(https://scenario-lab.pages.dev/) 내장 이슈 패널이 이 주소를 읽는다(읽기 전용 정적 피드).
// news.json·deals.json·market.json 과 완전히 독립 파일이라, 없거나 깨져도 다른 빌드·배포는 그대로 진행한다.
let issuesInfo = '없음';
try {
  const issuesSrc = path.join(__dirname, 'public', 'issues.json');
  if (fs.existsSync(issuesSrc)) {
    const issuesData = JSON.parse(fs.readFileSync(issuesSrc, 'utf8'));
    if (!issuesData || !Array.isArray(issuesData.items)) throw new Error('items 배열이 없습니다');
    fs.copyFileSync(issuesSrc, path.join(SITE, 'issues.json'));
    issuesInfo = issuesData.items.length + '종목 · ' + (issuesData.updatedAt || '-');
  }
} catch (e) {
  console.warn('  ! issues.json 복사 실패 — 이슈 피드 없이 빌드합니다: ' + e.message);
}

// 🛒 검색형 쿠팡 비교 가이드(정적 SEO 페이지): public/guides/ 안의 html·css 를 site/guides/ 로 그대로 복사한다.
// JS 없이 전문이 HTML 에 들어 있어 검색엔진이 바로 크롤링한다. 없거나 실패해도 나머지 빌드·배포는 그대로 진행한다.
let guidesInfo = '없음';
try {
  const guidesSrc = path.join(__dirname, 'public', 'guides');
  if (fs.existsSync(guidesSrc)) {
    const guidesDest = path.join(SITE, 'guides');
    fs.mkdirSync(guidesDest, { recursive: true });
    let copied = 0;
    for (const f of fs.readdirSync(guidesSrc)) {
      if (!/\.(html|css)$/i.test(f)) continue;
      fs.copyFileSync(path.join(guidesSrc, f), path.join(guidesDest, f));
      copied++;
    }
    guidesInfo = copied + '파일';
  }
} catch (e) {
  console.warn('  ! guides 복사 실패 — 비교 가이드 없이 빌드합니다: ' + e.message);
}

// 검색엔진용 robots.txt · sitemap.xml 도 site/ 루트로 복사한다(있을 때만).
for (const f of ['robots.txt', 'sitemap.xml']) {
  const src = path.join(__dirname, 'public', f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(SITE, f));
}

const kb = (n) => (fs.statSync(path.join(SITE, n)).size / 1024).toFixed(0) + 'KB';
console.log('생성: ' + SITE);
console.log('  index.html ' + kb('index.html') + ' · news.json ' + kb('news.json') + ' (' + newsPayload.items.length + '건)'
  + ' · deals.json ' + kb('deals.json') + ' (' + dealsPayload.items.length + '건)'
  + ' · market.json ' + kb('market.json') + ' (' + marketPayload.issueCount + '이슈 / 기사 ' + marketPayload.marketItemCount + '건)'
  + ' · issues.json ' + (issuesInfo === '없음' ? '없음' : kb('issues.json') + ' (' + issuesInfo + ')')
  + ' · guides ' + (guidesInfo === '없음' ? '없음' : guidesInfo)
  + (newsPayload.updatedAt ? ' · 수집 ' + newsPayload.updatedAt : ''));
