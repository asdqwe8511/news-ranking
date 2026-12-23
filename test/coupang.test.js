// collect-coupang.js 검증 (외부 패키지 없음: node --test)
// 실행: node --test test/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const coupang = require('../collect-coupang');

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hotdeal-test-')), 'deals.json');
const quiet = () => {};
const sample = [
  { productId: 101, productName: '탐사 화장지 30롤', productPrice: 15600, productImage: 'http://image.coupangcdn.com/a.jpg',
    productUrl: 'https://link.coupang.com/re/AFFSDP?lptag=AF1&pageKey=101', isRocket: true, isFreeShipping: false, categoryName: '생활용품' },
  { productId: 102, productName: '  무선   청소기 ', productPrice: '89000', productImage: 'https://image.coupangcdn.com/b.jpg',
    productUrl: 'https://link.coupang.com/re/AFFSDP?lptag=AF1&pageKey=102', isRocket: false, isFreeShipping: true, categoryName: '가전' },
  { productId: 103, productName: '위험한 링크', productPrice: 1000, productImage: 'https://image.coupangcdn.com/c.jpg',
    productUrl: 'https://evil.example.com/phish', isRocket: false, isFreeShipping: false, categoryName: 'x' },
  { productId: 101, productName: '중복 상품', productPrice: 1, productUrl: 'https://link.coupang.com/dup' },
  { productId: 104, productName: '', productPrice: 1, productUrl: 'https://link.coupang.com/empty' },
];

function mockFetch(response) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    if (response.throws) throw new Error('boom');
    return {
      ok: response.ok !== false, status: response.status || 200,
      text: async () => typeof response.body === 'string' ? response.body : JSON.stringify(response.body),
    };
  };
  fn.calls = calls;
  return fn;
}

test('signedDate: GMT yyMMddTHHmmssZ 형식', () => {
  assert.equal(coupang.signedDate(new Date('2026-12-22T00:15:30.123Z')), '261222T001530Z');
  assert.equal(coupang.signedDate(new Date('2026-01-02T03:04:05Z')), '260102T030405Z');
});

test('buildAuthorization: 공식 서명 규칙(datetime + GET + path + query)과 형식', () => {
  const now = new Date('2026-12-22T00:15:30Z');
  const uri = '/v2/providers/affiliate_open_api/apis/openapi/v1/products/goldbox?subId=news-ranking';
  const auth = coupang.buildAuthorization('GET', uri, 'AK', 'SK', now);
  // 쿠팡 공식 규칙: message = signed-date + method + path + queryString ('?' 제외)
  const expected = crypto.createHmac('sha256', 'SK')
    .update('261222T001530Z' + 'GET' + coupang.GOLDBOX_PATH + 'subId=news-ranking').digest('hex');
  assert.equal(auth, 'CEA algorithm=HmacSHA256, access-key=AK, signed-date=261222T001530Z, signature=' + expected);
  assert.match(auth, /^CEA algorithm=HmacSHA256, access-key=AK, signed-date=261222T001530Z, signature=[0-9a-f]{64}$/);
});

test('buildGoldboxUri: 골드박스 경로 + subId 인코딩', () => {
  assert.equal(coupang.buildGoldboxUri('news ranking'),
    '/v2/providers/affiliate_open_api/apis/openapi/v1/products/goldbox?subId=news%20ranking');
  assert.equal(coupang.buildGoldboxUri(''), coupang.GOLDBOX_PATH + '?subId=news-ranking');
});

test('normalizeDeal: http→https, 쿠팡 아닌 링크 차단, 공백 정리', () => {
  const a = coupang.normalizeDeal(sample[0]);
  assert.equal(a.image, 'https://image.coupangcdn.com/a.jpg');
  assert.equal(a.url, 'https://link.coupang.com/re/AFFSDP?lptag=AF1&pageKey=101');
  assert.equal(a.isRocket, true);
  const b = coupang.normalizeDeal(sample[1]);
  assert.equal(b.name, '무선 청소기');
  assert.equal(b.price, 89000);
  assert.equal(coupang.normalizeDeal(sample[2]), null); // 외부 도메인 링크
  assert.equal(coupang.normalizeDeal(sample[4]), null); // 이름 없음
  assert.equal(coupang.normalizeDeal(null), null);
});

test('fetchGoldbox: 골드박스 1회 호출, Authorization 헤더, 정규화·중복 제거', async () => {
  const f = mockFetch({ body: { rCode: '0', rMessage: '', data: sample } });
  const r = await coupang.fetchGoldbox({
    env: { COUPANG_ACCESS_KEY: 'AK', COUPANG_SECRET_KEY: 'SK', COUPANG_SUB_ID: 'chan1' },
    fetchImpl: f, now: () => new Date('2026-12-22T00:15:30Z'),
  });
  assert.equal(r.ok, true);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, 'https://api-gateway.coupang.com' + coupang.GOLDBOX_PATH + '?subId=chan1');
  assert.match(f.calls[0].init.headers.Authorization, /^CEA algorithm=HmacSHA256, access-key=AK, signed-date=261222T001530Z, signature=[0-9a-f]{64}$/);
  assert.equal(f.calls[0].init.method, 'GET');
  assert.equal(r.items.length, 2); // 위험 링크·중복·빈 이름 제외
  assert.deepEqual(r.items.map(i => i.productId), ['101', '102']);
});

test('fetchGoldbox: 시크릿 없으면 호출하지 않음', async () => {
  const f = mockFetch({ body: { rCode: '0', data: sample } });
  const r = await coupang.fetchGoldbox({ env: {}, fetchImpl: f });
  assert.deepEqual(r, { ok: false, reason: 'no-credentials' });
  assert.equal(f.calls.length, 0);
});

test('fetchGoldbox: 403 은 재시도 없이 즉시 중단', async () => {
  const f = mockFetch({ status: 403, ok: false, body: 'Forbidden' });
  const r = await coupang.fetchGoldbox({ env: { COUPANG_ACCESS_KEY: 'AK', COUPANG_SECRET_KEY: 'SK' }, fetchImpl: f });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'rate-limited-or-forbidden');
  assert.equal(r.status, 403);
  assert.equal(f.calls.length, 1);
});

test('fetchGoldbox: 비정상 응답(JSON 아님 / rCode 오류)은 실패로 처리', async () => {
  const r1 = await coupang.fetchGoldbox({ env: { COUPANG_ACCESS_KEY: 'A', COUPANG_SECRET_KEY: 'B' }, fetchImpl: mockFetch({ body: '<html>oops</html>' }) });
  assert.equal(r1.reason, 'invalid-json');
  const r2 = await coupang.fetchGoldbox({ env: { COUPANG_ACCESS_KEY: 'A', COUPANG_SECRET_KEY: 'B' }, fetchImpl: mockFetch({ body: { rCode: '1', rMessage: 'error' } }) });
  assert.equal(r2.reason, 'api-error');
  const r3 = await coupang.fetchGoldbox({ env: { COUPANG_ACCESS_KEY: 'A', COUPANG_SECRET_KEY: 'B' }, fetchImpl: mockFetch({ body: { rCode: '0', data: [] } }) });
  assert.equal(r3.reason, 'empty-result');
});

test('minIntervalMin: 기본 180분, 최소 60분', () => {
  assert.equal(coupang.minIntervalMin({}), 180);
  assert.equal(coupang.minIntervalMin({ COUPANG_MIN_INTERVAL_MIN: 'abc' }), 180);
  assert.equal(coupang.minIntervalMin({ COUPANG_MIN_INTERVAL_MIN: '10' }), 60);
  assert.equal(coupang.minIntervalMin({ COUPANG_MIN_INTERVAL_MIN: '240' }), 240);
});

test('main: 시크릿 없으면 건너뛰고 파일을 만들지 않는다 (graceful skip)', async () => {
  const file = tmpFile();
  const f = mockFetch({ body: { rCode: '0', data: sample } });
  const r = await coupang.main({ env: {}, outPath: file, fetchImpl: f, log: quiet });
  assert.equal(r.ok, true);
  assert.equal(r.skipped, 'no-credentials');
  assert.equal(f.calls.length, 0);
  assert.equal(fs.existsSync(file), false);
});

test('main: 30분 전 캐시는 API 를 부르지 않고 재사용', async () => {
  const file = tmpFile();
  const now = new Date('2026-12-22T00:00:00Z');
  const cache = { updatedAt: new Date(now.getTime() - 30 * 60000).toISOString(), items: [{ productId: '1', name: 'old', url: 'https://link.coupang.com/x' }] };
  fs.writeFileSync(file, JSON.stringify(cache));
  const f = mockFetch({ body: { rCode: '0', data: sample } });
  const r = await coupang.main({
    env: { COUPANG_ACCESS_KEY: 'AK', COUPANG_SECRET_KEY: 'SK' },
    outPath: file, fetchImpl: f, log: quiet, now: () => now,
  });
  assert.equal(r.skipped, 'fresh-cache');
  assert.equal(f.calls.length, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), cache);
});

test('main: 4시간 지난 캐시는 한 번 호출해서 갱신', async () => {
  const file = tmpFile();
  const now = new Date('2026-12-22T00:00:00Z');
  fs.writeFileSync(file, JSON.stringify({ updatedAt: new Date(now.getTime() - 240 * 60000).toISOString(), items: [{ productId: '1' }] }));
  const f = mockFetch({ body: { rCode: '0', data: sample } });
  const r = await coupang.main({
    env: { COUPANG_ACCESS_KEY: 'AK', COUPANG_SECRET_KEY: 'SK' },
    outPath: file, fetchImpl: f, log: quiet, now: () => now,
  });
  assert.equal(r.ok, true);
  assert.equal(r.count, 2);
  assert.equal(f.calls.length, 1);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(saved.updatedAt, '2026-12-22T00:00:00.000Z');
  assert.equal(saved.source, 'coupang-goldbox');
  assert.equal(saved.items.length, 2);
  assert.equal(saved.disclosure, coupang.DISCLOSURE);
});

test('main: 403 이면 기존 캐시를 그대로 유지하고 한 번만 호출', async () => {
  const file = tmpFile();
  const now = new Date('2026-12-22T00:00:00Z');
  const cache = { updatedAt: new Date(now.getTime() - 400 * 60000).toISOString(), items: [{ productId: '9', name: 'keep me', url: 'https://link.coupang.com/keep' }] };
  const before = JSON.stringify(cache);
  fs.writeFileSync(file, before);
  const f = mockFetch({ status: 403, ok: false, body: '{"rCode":"-1"}' });
  const r = await coupang.main({
    env: { COUPANG_ACCESS_KEY: 'AK', COUPANG_SECRET_KEY: 'SK' },
    outPath: file, fetchImpl: f, log: quiet, now: () => now,
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'rate-limited-or-forbidden');
  assert.equal(f.calls.length, 1); // 재시도 없음
  assert.equal(fs.readFileSync(file, 'utf8'), before); // 기존 캐시 그대로
});

test('main: 네트워크 오류·빈 응답도 기존 캐시 유지', async () => {
  const file = tmpFile();
  const now = new Date('2026-12-22T00:00:00Z');
  const before = JSON.stringify({ updatedAt: new Date(now.getTime() - 400 * 60000).toISOString(), items: [{ productId: '9' }] });
  fs.writeFileSync(file, before);
  const env = { COUPANG_ACCESS_KEY: 'AK', COUPANG_SECRET_KEY: 'SK' };

  const r1 = await coupang.main({ env, outPath: file, fetchImpl: mockFetch({ throws: true }), log: quiet, now: () => now });
  assert.equal(r1.reason, 'network-error');
  assert.equal(fs.readFileSync(file, 'utf8'), before);

  const r2 = await coupang.main({ env, outPath: file, fetchImpl: mockFetch({ body: { rCode: '0', data: [] } }), log: quiet, now: () => now });
  assert.equal(r2.reason, 'empty-result');
  assert.equal(fs.readFileSync(file, 'utf8'), before);
});

test('main: COUPANG_FORCE=1 이면 신선한 캐시도 무시하고 갱신', async () => {
  const file = tmpFile();
  const now = new Date('2026-12-22T00:00:00Z');
  fs.writeFileSync(file, JSON.stringify({ updatedAt: now.toISOString(), items: [{ productId: '1' }] }));
  const f = mockFetch({ body: { rCode: '0', data: sample } });
  const r = await coupang.main({
    env: { COUPANG_ACCESS_KEY: 'AK', COUPANG_SECRET_KEY: 'SK', COUPANG_FORCE: '1' },
    outPath: file, fetchImpl: f, log: quiet, now: () => now,
  });
  assert.equal(r.ok, true);
  assert.equal(f.calls.length, 1);
});
