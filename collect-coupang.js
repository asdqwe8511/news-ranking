// 쿠팡 파트너스 핫딜(골드박스) 수집기 — 외부 패키지 0개, Node.js 내장 모듈(crypto/fetch)만 사용
//
// 원칙
//  - 시크릿(COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY)은 환경변수(GitHub Actions Secrets)에서만 읽는다.
//    코드/저장소에는 절대 하드코딩하지 않는다.
//  - 시크릿이 없으면 아무 것도 하지 않고 조용히 건너뛴다(기존 캐시는 그대로 둔다).
//  - 쿠팡 파트너스 API는 호출 제한이 엄격하다(시간당 30회 초과 시 24시간 정지, 3회 누적 시 계정 정지).
//    → data/deals.json 의 updatedAt 을 보고 COUPANG_MIN_INTERVAL_MIN(기본 180분, 최소 60분) 이내면
//      API 를 부르지 않고 기존 캐시를 그대로 재사용한다.
//  - 403/429/기타 오류 응답은 재시도하지 않고 즉시 중단하며 기존 캐시를 유지한다.
//  - 기본 호출은 골드박스(GET /products/goldbox) 1회뿐이다.
//
// 실행: node collect-coupang.js
// 결과: data/deals.json
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const HOST = 'https://api-gateway.coupang.com';
const GOLDBOX_PATH = '/v2/providers/affiliate_open_api/apis/openapi/v1/products/goldbox';
const DATA_DIR = path.join(__dirname, 'data');
const OUT = path.join(DATA_DIR, 'deals.json');

const DEFAULT_MIN_INTERVAL_MIN = 180; // 기본 3시간
const FLOOR_MIN_INTERVAL_MIN = 60;    // 최소 1시간 밑으로는 못 내림
const MAX_ITEMS = 60;
const FETCH_TIMEOUT_MS = 15000;
const DEFAULT_SUB_ID = 'news-ranking';

const DISCLOSURE = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';

// 쿠팡 파트너스 공식 서명 형식: GMT 기준 yyMMdd'T'HHmmss'Z'
function signedDate(d) {
  const t = d instanceof Date ? d : new Date(d);
  return t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z').slice(2); // 예: 261222T001530Z
}

// Authorization 헤더 생성 (쿠팡 파트너스 Open API 공식 HMAC-SHA256 서명 규칙)
//   message = signed-date + HTTP method + path + queryString('?' 제외)
//   signature = hex(HMAC-SHA256(secretKey, message))
function buildAuthorization(method, uri, accessKey, secretKey, now) {
  const q = uri.indexOf('?');
  const pathPart = q === -1 ? uri : uri.slice(0, q);
  const query = q === -1 ? '' : uri.slice(q + 1);
  const datetime = signedDate(now || new Date());
  const message = datetime + String(method).toUpperCase() + pathPart + query;
  const signature = crypto.createHmac('sha256', String(secretKey)).update(message).digest('hex');
  return 'CEA algorithm=HmacSHA256, access-key=' + accessKey
    + ', signed-date=' + datetime + ', signature=' + signature;
}

function buildGoldboxUri(subId) {
  return GOLDBOX_PATH + '?subId=' + encodeURIComponent(subId || DEFAULT_SUB_ID);
}

// http→https 로 올리고, 허용된 쿠팡 도메인만 통과시킨다 (프론트로 흘러갈 외부 문자열 방어)
// 상품 링크: *.coupang.com (link.coupang.com 파트너스 링크) · 이미지: *.coupangcdn.com
function httpsUrl(u, extraHosts) {
  if (typeof u !== 'string') return '';
  const s = u.trim();
  if (!/^https?:\/\//i.test(s)) return '';
  const out = s.replace(/^http:\/\//i, 'https://');
  try {
    const host = new URL(out).hostname.toLowerCase();
    const ok = host === 'coupang.com' || host.endsWith('.coupang.com')
      || (extraHosts && extraHosts.some(h => host === h || host.endsWith('.' + h)));
    return ok ? out : '';
  } catch { return ''; }
}

function allowedProductUrl(u) {
  return httpsUrl(u); // 골드박스 상품 링크는 link.coupang.com 파트너스 링크
}

function allowedImageUrl(u) {
  return httpsUrl(u, ['coupangcdn.com']); // 이미지 CDN
}

function normalizeDeal(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.productName == null ? '' : raw.productName).replace(/\s+/g, ' ').trim().slice(0, 200);
  const url = allowedProductUrl(raw.productUrl);
  const price = Number(raw.productPrice);
  const id = raw.productId == null ? '' : String(raw.productId).slice(0, 40);
  if (!name || !url || !id) return null;
  return {
    productId: id,
    name,
    price: Number.isFinite(price) && price >= 0 ? Math.round(price) : 0,
    image: allowedImageUrl(raw.productImage),
    url,
    isRocket: raw.isRocket === true || raw.isRocket === 'true',
    isFreeShipping: raw.isFreeShipping === true || raw.isFreeShipping === 'true',
    category: String(raw.categoryName == null ? '' : raw.categoryName).trim().slice(0, 60),
  };
}

// 골드박스 1회 호출. 재시도 없음.
async function fetchGoldbox(opts) {
  const o = opts || {};
  const env = o.env || process.env;
  const fetchImpl = o.fetchImpl || fetch;
  const accessKey = (env.COUPANG_ACCESS_KEY || '').trim();
  const secretKey = (env.COUPANG_SECRET_KEY || '').trim();
  const subId = (env.COUPANG_SUB_ID || '').trim() || DEFAULT_SUB_ID;
  if (!accessKey || !secretKey) return { ok: false, reason: 'no-credentials' };

  const uri = buildGoldboxUri(subId);
  const now = (o.now && o.now()) || new Date();
  const auth = buildAuthorization('GET', uri, accessKey, secretKey, now);

  let res;
  try {
    res = await fetchImpl(HOST + uri, {
      method: 'GET',
      headers: {
        Authorization: auth,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'hotdeal-ranking/1.0',
      },
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(FETCH_TIMEOUT_MS) : undefined,
    });
  } catch (e) {
    return { ok: false, reason: 'network-error', message: e && e.message ? e.message : String(e) };
  }

  const status = res && typeof res.status === 'number' ? res.status : 0;
  if (status === 403 || status === 429) {
    return { ok: false, reason: 'rate-limited-or-forbidden', status };
  }
  if (!res || !res.ok) return { ok: false, reason: 'http-error', status };

  let body;
  try {
    const text = await res.text();
    body = JSON.parse(text);
  } catch (e) {
    return { ok: false, reason: 'invalid-json', status };
  }
  if (!body || String(body.rCode) !== '0' || !Array.isArray(body.data)) {
    return { ok: false, reason: 'api-error', status, rCode: body && body.rCode, rMessage: body && body.rMessage };
  }

  const seen = new Set();
  const items = [];
  for (const raw of body.data) {
    const d = normalizeDeal(raw);
    if (!d || seen.has(d.productId)) continue;
    seen.add(d.productId);
    items.push(d);
    if (items.length >= MAX_ITEMS) break;
  }
  if (!items.length) return { ok: false, reason: 'empty-result', status };
  return { ok: true, items };
}

function minIntervalMin(env) {
  const n = Number(env.COUPANG_MIN_INTERVAL_MIN);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_MIN_INTERVAL_MIN;
  return Math.max(FLOOR_MIN_INTERVAL_MIN, Math.round(n));
}

function readCache(file) {
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (j && typeof j === 'object' && Array.isArray(j.items)) return j;
  } catch { /* 캐시 없음/손상 → 없는 것으로 취급 */ }
  return null;
}

function cacheAgeMin(cache, now) {
  if (!cache || !cache.updatedAt) return Infinity;
  const t = Date.parse(cache.updatedAt);
  if (!Number.isFinite(t)) return Infinity;
  return (now.getTime() - t) / 60000;
}

function writeAtomic(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj));
  fs.renameSync(tmp, file);
}

async function main(opts) {
  const o = opts || {};
  const env = o.env || process.env;
  const log = o.log || ((...a) => console.log(...a));
  const file = o.outPath || OUT;
  const now = () => (o.now ? new Date(o.now()) : new Date());
  const minMin = minIntervalMin(env);
  const force = env.COUPANG_FORCE === '1';

  const accessKey = (env.COUPANG_ACCESS_KEY || '').trim();
  const secretKey = (env.COUPANG_SECRET_KEY || '').trim();
  const cache = readCache(file);

  // 1) 시크릿 없음 → 건너뜀 (기존 캐시 유지)
  if (!accessKey || !secretKey) {
    log('  쿠팡 핫딜: COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY 가 없어 건너뜁니다'
      + (cache ? ' (기존 캐시 유지, ' + cache.items.length + '건)' : ''));
    return { ok: true, skipped: 'no-credentials', cached: cache ? cache.items.length : 0 };
  }

  // 2) 캐시가 아직 신선하면 API 호출 안 함
  if (!force && cache) {
    const age = cacheAgeMin(cache, now());
    if (age >= 0 && age < minMin) {
      log('  쿠팡 핫딜: 캐시 재사용 (' + Math.round(age) + '분 경과 / 최소 ' + minMin + '분) · '
        + cache.items.length + '건 · 수집 ' + cache.updatedAt);
      return { ok: true, skipped: 'fresh-cache', cached: cache.items.length };
    }
  }

  // 3) 골드박스 1회 호출 (실패 시 재시도 없음, 기존 캐시 유지)
  const r = await fetchGoldbox({ env, fetchImpl: o.fetchImpl, now });
  if (!r.ok) {
    const detail = r.status ? ' HTTP ' + r.status : '';
    log('  쿠팡 핫딜: 수집 실패(' + r.reason + detail + ')' + (r.message ? ' — ' + r.message : '')
      + '. 재시도하지 않고 기존 캐시를 유지합니다' + (cache ? ' (' + cache.items.length + '건)' : ' (캐시 없음)'));
    return { ok: false, reason: r.reason, status: r.status || 0 };
  }

  const stamp = now().toISOString();
  const out = {
    updatedAt: stamp,
    fetchedAt: stamp,
    source: 'coupang-goldbox',
    disclosure: DISCLOSURE,
    count: r.items.length,
    items: r.items,
  };
  writeAtomic(file, out);
  log('  쿠팡 핫딜: 골드박스 ' + r.items.length + '건 수집 · ' + stamp);
  return { ok: true, count: r.items.length, updatedAt: stamp };
}

if (require.main === module) {
  main()
    .then(() => process.exit(0)) // 수집 실패/건너뜀도 워크플로를 깨지 않는다
    .catch((e) => { console.error('쿠팡 핫딜 수집 중 예기치 못한 오류:', e); process.exit(0); });
}

module.exports = {
  DISCLOSURE, GOLDBOX_PATH, DEFAULT_MIN_INTERVAL_MIN, FLOOR_MIN_INTERVAL_MIN,
  signedDate, buildAuthorization, buildGoldboxUri,
  normalizeDeal, fetchGoldbox, readCache, cacheAgeMin, minIntervalMin, main,
};
