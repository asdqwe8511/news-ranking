// 🛒 검색형 쿠팡 비교 가이드 (public/guides/*.html · sitemap.xml · robots.txt · index.html 링크) 검증
// 외부 패키지 없음: node --test test/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const GUIDES = path.join(PUBLIC, 'guides');
const BASE = 'https://asdqwe8511.github.io/news-ranking/';
const DISCLOSURE = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받을 수 있습니다.';

const GUIDE_FILES = ['winter-care-guide.html', 'tissue-bulk-guide.html', 'coffee-snack-guide.html'];
const ALL_FILES = ['index.html', ...GUIDE_FILES];

const read = (f) => fs.readFileSync(path.join(GUIDES, f), 'utf8');
const indexHtml = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
const buildSrc = fs.readFileSync(path.join(ROOT, 'build-pages.js'), 'utf8');

test('가이드 파일(허브 + 3편 + CSS)과 sitemap.xml·robots.txt 가 있다', () => {
  for (const f of [...ALL_FILES, 'guide.css']) {
    assert.ok(fs.existsSync(path.join(GUIDES, f)), 'missing public/guides/' + f);
  }
  assert.ok(fs.existsSync(path.join(PUBLIC, 'sitemap.xml')));
  assert.ok(fs.existsSync(path.join(PUBLIC, 'robots.txt')));
});

test('허브와 모든 가이드 페이지에 필수 메타(title·description·canonical·OG·Twitter)가 있다', () => {
  const titles = new Set();
  for (const f of ALL_FILES) {
    const html = read(f);
    assert.match(html, /<title>[^<]{15,}<\/title>/, f + ' title');
    assert.match(html, /<meta name="description" content="[^"]{40,}">/, f + ' description');
    const canonical = f === 'index.html' ? BASE + 'guides/' : BASE + 'guides/' + f;
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`), f + ' canonical');
    assert.match(html, /<meta property="og:title" content="[^"]+">/);
    assert.match(html, /<meta property="og:description" content="[^"]+">/);
    assert.ok(html.includes(`<meta property="og:url" content="${canonical}">`));
    assert.ok(html.includes(`<meta property="og:image" content="${BASE}og.png">`));
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
    assert.match(html, /<meta name="twitter:title" content="[^"]+">/);
    assert.ok(html.includes(`<meta name="twitter:image" content="${BASE}og.png">`));
    titles.add(html.match(/<title>([^<]+)<\/title>/)[1]);
    assert.ok(html.includes('<link rel="stylesheet" href="guide.css">'));
  }
  assert.equal(titles.size, ALL_FILES.length, '페이지마다 title 이 달라야 한다');
});

test('필수 쿠팡 파트너스 고지가 모든 페이지의 상단(main 앞)과 하단(footer)에 있다', () => {
  for (const f of ALL_FILES) {
    const html = read(f);
    const mainAt = html.indexOf('<main');
    const footAt = html.indexOf('<footer');
    assert.ok(mainAt > 0 && footAt > mainAt, f + ' main/footer');
    const top = html.slice(0, mainAt);
    const bottom = html.slice(footAt);
    assert.ok(top.includes(DISCLOSURE), f + ' 상단 고지');
    assert.ok(bottom.includes(DISCLOSURE), f + ' 하단 고지');
    assert.ok(html.split(DISCLOSURE).length - 1 >= 2, f + ' 고지 2회 이상');
  }
});

test('모든 상품 링크는 한 번의 탭으로 쿠팡으로 가는 파트너스 <a> 링크다', () => {
  for (const f of ALL_FILES) {
    const html = read(f);
    const anchors = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g)];
    const coupang = anchors.filter(m => m[1].includes('link.coupang.com'));
    if (f === 'index.html') {
      assert.ok(coupang.length === 0, '허브에는 상품 링크를 두지 않는다');
      continue;
    }
    assert.ok(coupang.length >= 14, f + ' 쿠팡 링크가 너무 적다: ' + coupang.length);
    for (const m of coupang) {
      const tag = m[0];
      const href = m[1].replace(/&amp;/g, '&');   // HTML 속성이라 & 가 &amp; 로 인코딩돼 있다
      assert.ok(href.startsWith('https://link.coupang.com/re/AFFSDP?') || href.startsWith('https://link.coupang.com/re/AFFTDP?'), f + ' 파트너스 URL');
      assert.ok(tag.includes('target="_blank"'), f + ' target=_blank');
      assert.ok(tag.includes('rel="nofollow sponsored noopener"'), f + ' rel');
      assert.ok(href.includes('lptag=AF2918695'), f + ' 추적 코드');
    }
    // 상품 카드 + 비교표 버튼 = 7종 × 3개(이미지·버튼·표 버튼) = 21
    assert.equal(coupang.length, 21, f + ' 상품 링크 21개(7종×3)');
  }
});

test('가이드 3편: 3줄 요약·비교표·상품별 선택 기준·FAQ 3개·관련 링크가 있다', () => {
  for (const f of GUIDE_FILES) {
    const html = read(f);
    assert.ok(html.includes('3줄 핵심 요약'), f + ' 3줄 요약');
    assert.equal((html.match(/<section class="summary"/g) || []).length, 1);
    const sum = html.slice(html.indexOf('<section class="summary"'), html.indexOf('</section>', html.indexOf('<section class="summary"')));
    assert.equal((sum.match(/<li>/g) || []).length, 3, f + ' 요약 3줄');
    assert.ok(html.includes('<table class="cmp">'), f + ' 비교표');
    assert.equal((html.match(/<article class="pick"/g) || []).length, 7, f + ' 상품 카드 7개');
    assert.equal((html.match(/<h4>이런 분께 추천<\/h4>/g) || []).length, 7, f + ' 추천 7개');
    assert.equal((html.match(/<h4>체크할 점<\/h4>/g) || []).length, 7, f + ' 체크 7개');
    assert.equal((html.match(/class="faq-item"/g) || []).length, 3, f + ' FAQ 3개');
    assert.ok(html.includes('href="../#hotdeal"'), f + ' 핫딜 탭 링크');
    assert.ok((html.match(/class="rel"/g) || []).length >= 2, f + ' 다른 가이드 링크');
  }
});

test('가이드 가격은 모두 "일반판매가"로 표기하고 할인율·임의 정가를 만들지 않는다', () => {
  for (const f of GUIDE_FILES) {
    const html = read(f);
    assert.ok(html.includes('일반판매가'), f);
    assert.equal(html.includes('할인율'), false, f + ' 할인율 문구 없음');
    assert.equal(html.includes('정가'), false, f + ' 정가 문구 없음');
    assert.equal(/%\s*할인|discount/i.test(html), false, f + ' 할인 계산 없음');
    // 카드마다 일반판매가 라벨 + 가격
    assert.equal((html.match(/<span class="plabel">일반판매가<\/span>/g) || []).length, 7, f + ' 카드 7개 라벨');
    const prices = [...html.matchAll(/<b>([\d,]+)원<\/b>/g)].map(m => m[1]);
    assert.equal(prices.length, 7, f + ' 가격 7개');
    for (const p of prices) assert.match(p, /^\d{1,3}(,\d{3})+$/, '천 단위 쉼표');
  }
  // 허브에도 할인율 숫자를 만들지 않는다 (favicon data URI 의 %22 인코딩은 제외)
  assert.equal(/%/.test(read('index.html').replace(/data:image\/svg\+xml,[^"]+/g, '')), false);
});

test('JSON-LD(ItemList·FAQPage·BreadcrumbList·CollectionPage)가 유효한 JSON 이다', () => {
  const lds = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(m => JSON.parse(m[1]));

  const hub = lds(read('index.html'));
  const coll = hub.find(x => x['@type'] === 'CollectionPage');
  assert.ok(coll, '허브 CollectionPage');
  assert.equal(coll.mainEntity['@type'], 'ItemList');
  assert.equal(coll.mainEntity.numberOfItems, 3);
  for (const it of coll.mainEntity.itemListElement) {
    const file = it.url.replace(BASE + 'guides/', '');
    assert.ok(GUIDE_FILES.includes(file), '허브 링크 대상: ' + it.url);
  }

  for (const f of GUIDE_FILES) {
    const data = lds(read(f));
    const list = data.find(x => x['@type'] === 'ItemList');
    assert.ok(list, f + ' ItemList');
    assert.equal(list.itemListElement.length, 7, f + ' ItemList 7개');
    assert.equal(new Set(list.itemListElement.map(x => x.url)).size, 7, f + ' 상품 URL 중복 없음');
    for (const it of list.itemListElement) {
      assert.equal(it.item['@type'], 'Product');
      assert.equal(it.item.offers.priceCurrency, 'KRW');
      assert.match(it.item.offers.price, /^\d+$/);
      assert.ok(it.item.offers.url.startsWith('https://link.coupang.com/'));
    }
    const faq = data.find(x => x['@type'] === 'FAQPage');
    assert.ok(faq, f + ' FAQPage');
    assert.equal(faq.mainEntity.length, 3, f + ' FAQ 3개');
    for (const q of faq.mainEntity) {
      assert.equal(q['@type'], 'Question');
      assert.equal(q.acceptedAnswer['@type'], 'Answer');
      assert.ok(q.name.length > 5 && q.acceptedAnswer.text.length > 10);
    }
    assert.ok(data.some(x => x['@type'] === 'BreadcrumbList'), f + ' BreadcrumbList');
  }
});

test('시나리오랩 등 무관한 채널·브랜드 언급이 없고 키·비밀 값도 없다', () => {
  for (const f of [...ALL_FILES]) {
    const html = read(f);
    for (const bad of ['시나리오랩', 'scenario-lab', 'scenariolab', '에펨코', '디시인사이드', 'COUPANG_ACCESS_KEY', 'COUPANG_SECRET_KEY']) {
      assert.equal(html.includes(bad), false, f + ' 에 "' + bad + '" 금지');
    }
  }
  const guideHtml = read('index.html') + read(GUIDE_FILES[0]) + read(GUIDE_FILES[1]) + read(GUIDE_FILES[2]);
  assert.equal(/scenariolab_kr|asdqwe855|@jqhws/i.test(guideHtml), false);
});

test('허브: 가이드 3편 카드 + #hotdeal 실시간 핫딜 탭 연결', () => {
  const html = read('index.html');
  for (const f of GUIDE_FILES) assert.ok(html.includes(`href="${f}"`), '허브 카드 링크 ' + f);
  assert.ok(html.includes('href="../#hotdeal"'), '핫딜 탭 연결');
  assert.ok(html.includes('실시간 핫딜 랭킹'), '핫딜 배너 문구');
  assert.ok(html.includes('이렇게 만들었어요'));
});

test('index.html 에 🛒 비교 가이드 링크 버튼 1개가 추가됐고 기존 탭·배너 코드는 그대로다', () => {
  const btn = indexHtml.match(/<a class="guide-btn" href="guides\/"[^>]*>🛒 비교 가이드<\/a>/g) || [];
  assert.equal(btn.length, 1, 'guide-btn 링크 1개');
  assert.ok(indexHtml.includes('.guide-btn{'));
  // 기존 4개 뷰 탭·배너 설정 유지 (회귀 방지)
  assert.ok(indexHtml.includes('<button class="vtab on" data-view="deals">🔥 핫딜 랭킹</button>'));
  assert.ok(indexHtml.includes('<button class="vtab" data-view="fav">★ 찜'));
  assert.match(indexHtml, /trackingCode:\s*'AF2918695'/);
});

test('build-pages.js 가 public/guides 와 robots.txt·sitemap.xml 을 site/ 로 복사한다', () => {
  assert.ok(buildSrc.includes("'public', 'guides'"));
  assert.ok(buildSrc.includes("'guides'"));
  assert.ok(buildSrc.includes("'robots.txt'"));
  assert.ok(buildSrc.includes("'sitemap.xml'"));
  // 복사 실패해도 빌드가 계속되도록 try/catch 로 감싼다
  assert.match(buildSrc, /try \{[\s\S]{0,400}public', 'guides'[\s\S]{0,900}guides 복사 실패/);
});

test('sitemap.xml 에 홈·허브·가이드 3편이 있고 robots.txt 가 sitemap 을 가리킨다', () => {
  const sm = fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
  for (const u of [BASE, BASE + 'guides/', ...GUIDE_FILES.map(f => BASE + 'guides/' + f)]) {
    assert.ok(sm.includes('<loc>' + u + '</loc>'), 'sitemap ' + u);
  }
  assert.ok(sm.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  const rb = fs.readFileSync(path.join(PUBLIC, 'robots.txt'), 'utf8');
  assert.match(rb, /User-agent: \*/);
  assert.ok(rb.includes('Allow: /'));
  assert.ok(rb.includes('Sitemap: ' + BASE + 'sitemap.xml'));
});
