// 뉴스실시간 로컬 서버 — 주기 수집 + 정적 페이지 + JSON API
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { main: collect } = require('./collect');
const { main: collectDeals } = require('./collect-coupang');
const marketCore = require('./market-core');

// 5190은 이 PC의 다른 프로그램이 이미 쓰고 있어 5195를 쓴다 (2026-08-27 확인)
const PORT = Number(process.env.PORT) || 5195;
const INTERVAL_MIN = Number(process.env.INTERVAL_MIN) || 3; // 수집 주기(분)
const DATA_DIR = path.join(__dirname, 'data');
const DATA = path.join(DATA_DIR, 'news.json');
const DEALS = path.join(DATA_DIR, 'deals.json');
const PUB = path.join(__dirname, 'public');

let collecting = false;
let lastRun = 0;
let lastError = null;

async function runCollect(reason) {
  if (collecting) return false;
  collecting = true;
  console.log('[' + new Date().toLocaleTimeString('ko-KR') + '] 수집 시작 (' + reason + ')');
  try {
    await collect();
    lastError = null;
  } catch (e) {
    lastError = e.message;
    console.error('  수집 실패:', e.message);
  }
  // 쿠팡 핫딜은 collect-coupang.js 내부 캐시(기본 180분)가 신선하면 API를 부르지 않는다.
  // 어떤 실패에도 뉴스 수집·서버를 막지 않는다.
  try {
    await collectDeals({ env: process.env });
  } catch (e) {
    console.error('  쿠팡 핫딜 수집 실패:', e.message);
  }
  collecting = false;
  lastRun = Date.now();
  return true;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sendJson(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://localhost').pathname;

  // 뉴스 데이터
  if (p === '/api/news') {
    fs.readFile(DATA, (err, buf) => {
      if (err) return sendJson(res, 503, { error: '아직 수집 전입니다', collecting });
      res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
      res.end(buf);
    });
    return;
  }

  // 핫딜 데이터 (골드박스 캐시)
  if (p === '/api/deals') {
    fs.readFile(DEALS, (err, buf) => {
      if (err) return sendJson(res, 503, { error: '아직 핫딜 데이터가 없습니다', collecting });
      res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
      res.end(buf);
    });
    return;
  }

  // 💸 돈·시장 속보: data/news.json 에서 매번 계산한다 (추가 파일·추가 수집 없음)
  if (p === '/api/market') {
    fs.readFile(DATA, (err, buf) => {
      if (err) return sendJson(res, 503, { error: '아직 수집 전입니다', collecting });
      try {
        sendJson(res, 200, marketCore.buildMarketData(JSON.parse(buf.toString('utf8'))));
      } catch (e) {
        sendJson(res, 500, { error: '시장 속보 생성 실패', issues: [] });
      }
    });
    return;
  }

  // 상태 (수집 중 여부 / 다음 수집까지 남은 시간)
  if (p === '/api/status') {
    const nextIn = Math.max(0, INTERVAL_MIN * 60000 - (Date.now() - lastRun));
    return sendJson(res, 200, { collecting, lastRun, nextInMs: nextIn, intervalMin: INTERVAL_MIN, lastError });
  }

  // 즉시 수집
  if (p === '/api/refresh') {
    if (collecting) return sendJson(res, 200, { started: false, collecting: true });
    runCollect('수동');
    return sendJson(res, 200, { started: true });
  }

  // 정적 파일
  const file = path.join(PUB, p === '/' ? 'index.html' : p.replace(/^\/+/, ''));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  });
});

// 같은 Wi-Fi의 휴대폰·다른 PC에서 접속할 주소를 찾는다
function lanAddresses() {
  const out = [];
  const nets = require('os').networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const ni of nets[name] || []) {
      if (ni.family === 'IPv4' && !ni.internal) out.push({ name, ip: ni.address });
    }
  }
  return out;
}

// 주소를 지정하지 않으면 듀얼스택(::)으로 열려 localhost와 LAN IPv4가 모두 붙는다.
// '0.0.0.0'을 명시하면 IPv4 전용이 되어 ::1로 들어오는 localhost 접속이 끊긴다.
server.listen(PORT, () => {
  console.log('뉴스실시간 서버');
  console.log('  이 PC     http://localhost:' + PORT);
  for (const a of lanAddresses()) {
    console.log('  ' + a.name.padEnd(9) + ' http://' + a.ip + ':' + PORT + '   ← 휴대폰/다른 PC');
  }
  console.log('  (같은 Wi-Fi에서만. 접속이 안 되면 방화벽에서 ' + PORT + ' 포트를 열어야 한다)');
  console.log('수집 주기: ' + INTERVAL_MIN + '분 · 쿠팡 핫딜: 캐시 기준 180분(COUPANG_MIN_INTERVAL_MIN)');
  const fresh = fs.existsSync(DATA) && (Date.now() - fs.statSync(DATA).mtimeMs) < INTERVAL_MIN * 60000;
  if (fresh) {
    lastRun = fs.statSync(DATA).mtimeMs;
    console.log('기존 데이터가 최신이라 즉시 수집은 건너뜁니다.');
    collectDeals({ env: process.env }).catch(() => {});
  }
  else runCollect('시작');
  setInterval(() => runCollect('주기'), INTERVAL_MIN * 60000);
});
