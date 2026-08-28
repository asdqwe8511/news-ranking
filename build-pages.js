// public/index.html + data/news.json -> site/  (GitHub Pages 배포용)
//
// Pages는 일반 웹사이트라 아티팩트와 달리 제약이 없다.
//   - 썸네일은 네이버 주소를 그대로 쓴다 (내장 불필요 → 페이지가 20KB로 가볍다)
//   - 데이터는 같은 폴더의 news.json 을 화면이 주기적으로 다시 읽는다
// 워크플로(.github/workflows/update.yml)가 collect.js -> 이 스크립트 순으로 돌린다.
'use strict';
const fs = require('fs');
const path = require('path');

const TPL = path.join(__dirname, 'public', 'index.html');
const SRC = path.join(__dirname, 'data', 'news.json');
const SITE = path.join(__dirname, 'site');

const d = JSON.parse(fs.readFileSync(SRC, 'utf8'));

// 화면이 쓰지 않는 필드를 덜어내 전송량을 줄인다 (oid/aid/rankScore/sections 등)
const items = d.items.map(i => ({
  url: i.url, title: i.title, press: i.press, section: i.section, time: i.time,
  image: i.image, commentCount: i.commentCount, viewRank: i.viewRank,
  hotScore: i.hotScore, deltaComment: i.deltaComment,
  rankDelta: i.rankDelta, isNew: i.isNew, firstSeen: i.firstSeen,
}));

fs.mkdirSync(SITE, { recursive: true });
fs.copyFileSync(TPL, path.join(SITE, 'index.html'));

// 링크 미리보기 카드 (node make-og.js 로 만들어 둔 것)
const og = path.join(__dirname, 'public', 'og.png');
if (fs.existsSync(og)) fs.copyFileSync(og, path.join(SITE, 'og.png'));
else console.warn('  ! public/og.png 이 없습니다. 링크 미리보기 이미지가 빠집니다.');
fs.writeFileSync(path.join(SITE, 'news.json'),
  JSON.stringify({ updatedAt: d.updatedAt, count: d.count, presses: d.presses, items }));
fs.writeFileSync(path.join(SITE, '.nojekyll'), ''); // Jekyll 처리 건너뛰기

const kb = (n) => (fs.statSync(path.join(SITE, n)).size / 1024).toFixed(0) + 'KB';
console.log('생성: ' + SITE);
console.log('  index.html ' + kb('index.html') + ' · news.json ' + kb('news.json')
  + ' · 기사 ' + items.length + '건 · 수집 ' + d.updatedAt);
