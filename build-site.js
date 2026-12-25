// public/index.html + data/news.json -> dist/news-ranking.html  (아티팩트 발행용 단독 파일)
//
// 아티팩트 발행 환경은 외부 호스트 요청이 전부 차단된다. 그래서
//   - 뉴스 데이터를 window.SNAPSHOT 으로 굽고
//   - 썸네일도 네이버 주소 대신 base64 data URI로 굽는다.
// 화면(public/index.html)은 window.SNAPSHOT 을 스스로 감지해 '스냅샷' 모드로 동작한다.
//
// GitHub Pages 용 빌드는 이 스크립트가 아니라 build-pages.js 를 쓴다.
// (Pages는 일반 웹사이트라 이미지 내장이 필요 없고 데이터도 주기적으로 갱신된다)
'use strict';
const fs = require('fs');
const path = require('path');
const marketCore = require('./market-core');

const TPL = path.join(__dirname, 'public', 'index.html');
const SRC = path.join(__dirname, 'data', 'news.json');
const OUT = path.join(__dirname, 'dist', 'news-ranking.html');

// 네이버가 실제로 리사이즈해 주는 프리셋만 유효하다. 목록에 없는 크기를 넣으면
// 파라미터가 무시되고 원본(수백 KB)이 내려와 용량이 폭발한다.
// 유효: nf70_70(3KB) nf100_100(6KB) nf160_109(8KB) nf176_120(10KB) nf220_150(14KB)
const THUMB = 'nf160_109';
const LIMIT_MB = 15; // 아티팩트 한도 16MB

const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36' };

async function pool(items, size, fn) {
  const res = new Array(items.length);
  let i = 0, done = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (i < items.length) {
      const k = i++;
      try { res[k] = await fn(items[k]); } catch { res[k] = null; }
      if (++done % 100 === 0) process.stdout.write('  이미지 ' + done + '/' + items.length + '\r');
    }
  }));
  return res;
}

async function toDataUri(url) {
  const r = await fetch(url.replace(/type=nf\d+_\d+/, 'type=' + THUMB), { headers: UA });
  if (!r.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 60000) return null; // 프리셋이 무시돼 원본이 온 경우는 버린다
  return 'data:' + (r.headers.get('content-type') || 'image/jpeg') + ';base64,' + buf.toString('base64');
}

async function main() {
  const d = JSON.parse(fs.readFileSync(SRC, 'utf8'));
  let html = fs.readFileSync(TPL, 'utf8');

  const withImg = d.items.filter(a => a.image);
  console.log('썸네일 ' + withImg.length + '건 내려받는 중…');
  const uris = await pool(withImg, 16, (a) => toDataUri(a.image));
  let ok = 0;
  withImg.forEach((a, i) => { if (uris[i]) { a.image = uris[i]; ok++; } else { a.image = ''; } });
  console.log('  내장 완료 ' + ok + '/' + withImg.length);

  // 화면이 실제로 쓰는 필드만 남긴다
  const items = d.items.map(i => ({
    url: i.url, title: i.title, press: i.press, section: i.section, time: i.time,
    image: i.image, commentCount: i.commentCount, viewRank: i.viewRank,
    hotScore: i.hotScore, deltaComment: i.deltaComment,
    rankDelta: i.rankDelta, isNew: i.isNew, firstSeen: i.firstSeen,
  }));
  const payload = JSON.stringify({ updatedAt: d.updatedAt, count: d.count, presses: d.presses, items })
    .replace(/<\//g, '<\\/'); // </script> 조기 종료 방지
  // 💸 돈·시장 속보도 같은 스냅샷에 굽어 단독 파일에서 동작하게 한다
  const marketPayload = JSON.stringify(marketCore.buildMarketData(d)).replace(/<\//g, '<\\/');

  // 아티팩트가 doctype/head/body를 직접 감싸므로 제거한다
  html = html
    .replace('<!DOCTYPE html>\n<html lang="ko">\n<head>\n', '')
    .replace('<meta charset="utf-8">\n', '')
    .replace('<meta name="viewport" content="width=device-width, initial-scale=1">\n', '')
    .replace('</head>\n<body>\n', '')
    .replace('</body>\n</html>\n', '');

  const mark = "let DATA = null, sort = 'hot';";
  if (!html.includes(mark)) {
    console.error('템플릿에서 DATA 선언을 찾지 못했습니다. public/index.html 이 바뀌었는지 확인하세요.');
    process.exit(1);
  }
  html = html.replace(mark, 'window.SNAPSHOT = ' + payload + ';\nwindow.MARKET_SNAPSHOT = ' + marketPayload + ';\n' + mark);

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, html);

  const mb = Buffer.byteLength(html) / 1048576;
  console.log('생성: ' + OUT);
  console.log('  기사 ' + items.length + '건 · 썸네일 ' + ok + '건 · ' + mb.toFixed(1) + 'MB');
  if (mb > LIMIT_MB) {
    console.error('  ! 용량 초과. THUMB 을 더 작은 프리셋(nf100_100, nf70_70)으로 낮추세요.');
    process.exit(1);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
