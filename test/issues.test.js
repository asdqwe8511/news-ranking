// public/issues.json · 📈 오늘의 이슈 종목 피드 검증 (외부 패키지 없음: node --test)
// 실행: node --test test/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'public', 'issues.json');
const raw = fs.readFileSync(SRC, 'utf8');
const data = JSON.parse(raw);
const buildSrc = fs.readFileSync(path.join(ROOT, 'build-pages.js'), 'utf8');

const MARKETS = ['KR', 'US', 'CRYPTO'];
const TABS = { KR: '한국주식', US: '해외주식', CRYPTO: '코인' };

test('issues.json: 상단 메타 — 스키마·고지·기준일', () => {
  assert.equal(data.schemaVersion, 1);
  assert.ok(data.title && data.title.includes('이슈'));
  assert.ok(!Number.isNaN(Date.parse(data.updatedAt)), 'updatedAt 은 ISO 날짜여야 한다');
  assert.ok(typeof data.disclaimer === 'string' && data.disclaimer.includes('투자 권유'), '투자 권유 아님 고지가 있어야 한다');
  assert.ok(typeof data.source === 'string' && data.source.includes('scenario-lab.pages.dev'));
  assert.ok(Array.isArray(data.items) && data.items.length >= 5, '초기 이슈 종목 5개 이상');
});

test('issues.json: 종목 항목 — 필수 필드·차트 연동 정보', () => {
  const ids = new Set();
  for (const it of data.items) {
    assert.ok(it.id && !ids.has(it.id), 'id 중복/누락: ' + it.id);
    ids.add(it.id);
    assert.match(it.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(it.name && it.ticker, 'name·ticker 필수');
    assert.ok(MARKETS.includes(it.market), 'market 값: ' + it.market);
    assert.ok(it.marketLabel && it.issueTitle && it.summary, '라벨·이슈 제목·요약 필수: ' + it.name);
    assert.ok(Array.isArray(it.highlights) && it.highlights.length >= 1, '핵심 이슈 목록: ' + it.name);
    assert.ok(typeof it.price === 'number' && isFinite(it.price) && it.price > 0, '현재가 숫자: ' + it.name);
    assert.ok(['KRW', 'USD'].includes(it.currency));
    assert.ok(it.changePct === null || (typeof it.changePct === 'number' && isFinite(it.changePct)));
    const L = it.levels || {};
    for (const k of ['support', 'resistance', 'stop']) {
      assert.ok(typeof L[k] === 'number' && isFinite(L[k]) && L[k] > 0, it.name + ' levels.' + k);
    }
    assert.ok(typeof it.rsi === 'number' && it.rsi >= 0 && it.rsi <= 100, it.name + ' RSI 0~100');
    const ins = it.instrument || {};
    assert.equal(ins.tab, TABS[it.market], it.name + ' 시장 탭');
    assert.ok(ins.resultCode && ins.search && Array.isArray(ins.verify) && ins.verify.length > 0, it.name + ' 차트 연동 정보');
  }
});

test('issues.json: 최신 날짜가 위로 정렬되고, 종목별 가격대가 서로 맞다', () => {
  for (let i = 1; i < data.items.length; i++) {
    assert.ok(data.items[i - 1].date >= data.items[i].date, 'date 내림차순이어야 한다');
  }
  const sk = data.items.find(i => i.ticker === '000660');
  assert.equal(sk.price, 1178000);
  assert.equal(sk.levels.support, 1171000);
  assert.equal(sk.levels.resistance, 1872500);
  assert.equal(sk.levels.stop, 1101000);
  assert.equal(sk.rsi, 46.2);
  const tsla = data.items.find(i => i.ticker === 'TSLA');
  assert.equal(tsla.price, 393.52);
  const btc = data.items.find(i => i.ticker === 'BTCUSDT');
  assert.equal(btc.price, 49770);
  assert.equal(btc.levels.entry, 47470.6);
  assert.equal(btc.levels.target, 52474.5);
  assert.equal(btc.levels.stop, 44413.9);
  assert.equal(btc.rsi, 49.0);
  const ahn = data.items.find(i => i.ticker === '053800');
  assert.equal(ahn.price, 358000);
  assert.equal(ahn.levels.support, 326400);
  assert.equal(ahn.levels.resistance, 395000);
  assert.equal(ahn.levels.stop, 312500);
  assert.equal(ahn.rsi, 83.0);
  const eth = data.items.find(i => i.ticker === 'ETHUSDT');
  assert.equal(eth.price, 1575);
  assert.equal(eth.levels.support, 1303.73);
  assert.equal(eth.levels.resistance, 1779.0);
  assert.equal(eth.levels.entry, 1589.99);
  assert.equal(eth.levels.target, 1908.27);
  assert.equal(eth.levels.stop, 1445.1);
  assert.equal(eth.rsi, 52.0);
});

test('build-pages.js: issues.json 을 site/issues.json 으로 복사한다 (워크플로 변경 없음)', () => {
  assert.ok(buildSrc.includes("'issues.json'"), 'build-pages.js 가 issues.json 을 다뤄야 한다');
  assert.ok(buildSrc.includes("'public', 'issues.json'"), '원본은 public/issues.json');
  assert.ok(buildSrc.includes("copyFileSync(issuesSrc, path.join(SITE, 'issues.json'))"), 'site/issues.json 으로 복사');
  execFileSync(process.execPath, ['build-pages.js'], { cwd: ROOT, stdio: 'pipe' });
  const built = JSON.parse(fs.readFileSync(path.join(ROOT, 'site', 'issues.json'), 'utf8'));
  assert.equal(built.items.length, data.items.length, '배포 산출물에 모든 종목이 들어가야 한다');
});
