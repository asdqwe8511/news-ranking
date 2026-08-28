// 링크 미리보기(Open Graph) 이미지 public/og.png 를 만든다.
//
// 스크린샷은 브라우저 창 크기·DPI 때문에 정확히 1200x630 이 나오지 않는다.
// 그래서 임시 서버를 띄우고, 브라우저가 캔버스에 직접 그린 뒤 PNG를 되돌려주게 한다.
//
// 사용법:
//   1) node make-og.js          (5199 포트에서 대기)
//   2) 브라우저로 http://localhost:5199 접속
//   3) 저장되면 스크립트가 스스로 종료된다
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 5199;
const OUT = path.join(__dirname, 'public', 'og.png');

const PAGE = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>og 생성</title>
<style>body{font-family:"Malgun Gothic",sans-serif;background:#111;color:#eee;padding:20px}
canvas{max-width:100%;border:1px solid #333}</style></head><body>
<p id="msg">그리는 중…</p><canvas id="c" width="1200" height="630"></canvas>
<script>
const c = document.getElementById('c'), x = c.getContext('2d');
const W = 1200, H = 630;
const RED = '#E11D48', RED_LT = '#FF4D63', DIM = '#9FB0C2', FAINT = '#54657A';
const F = (w, s) => w + ' ' + s + 'px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';

// 바탕
x.fillStyle = '#0E141B'; x.fillRect(0, 0, W, H);

// 우측 상단 붉은 광원
const g = x.createRadialGradient(1060, 40, 0, 1060, 40, 560);
g.addColorStop(0, 'rgba(225,29,72,.26)'); g.addColorStop(1, 'rgba(225,29,72,0)');
x.fillStyle = g; x.fillRect(0, 0, W, H);

// LIVE 배지
x.font = F(800, 21);
const bw = x.measureText('LIVE').width + 64;
x.fillStyle = 'rgba(225,29,72,.16)';
x.beginPath(); x.roundRect(80, 88, bw, 46, 23); x.fill();
x.fillStyle = RED; x.beginPath(); x.arc(105, 111, 6, 0, 6.284); x.fill();
x.fillStyle = RED_LT; x.textBaseline = 'middle';
x.fillText('LIVE', 121, 112);

// 제목 — 색이 바뀌는 부분을 이어 붙여 그린다
x.textBaseline = 'alphabetic';
x.font = F(800, 96);
let tx = 80;
const parts = [['실시간 ', '#E7ECF2'], ['뉴스 ', RED_LT], ['랭킹', '#E7ECF2']];
for (const [t, color] of parts) { x.fillStyle = color; x.fillText(t, tx, 262); tx += x.measureText(t).width; }

// 부제
x.font = F(500, 30); x.fillStyle = DIM;
x.fillText('지금 한국에서 가장 많이 읽히는 기사를', 80, 330);
x.fillText('한 화면에서 순위로', 80, 374);

// 우측 하단 순위 막대 (장식 — 실제 기사 아님)
const bars = [[1, 1.00, RED], [2, .82, '#B8324B'], [3, .67, '#7E2B3C'], [4, .54, '#3A4757'], [5, .41, '#2C3745']];
bars.forEach(([n, w, color], i) => {
  const y = 424 + i * 40;
  x.font = F(800, 26); x.fillStyle = n <= 3 ? RED_LT : FAINT;
  x.textAlign = 'right'; x.textBaseline = 'middle';
  x.fillText(String(n), 752, y);
  x.fillStyle = '#1E2836'; x.beginPath(); x.roundRect(772, y - 6, 348, 12, 6); x.fill();
  x.fillStyle = color; x.beginPath(); x.roundRect(772, y - 6, 348 * w, 12, 6); x.fill();
});

// 하단 설명
x.textAlign = 'left'; x.textBaseline = 'alphabetic';
x.font = F(500, 24); x.fillStyle = FAINT;
x.fillText('네이버 조회 랭킹 · 실제 댓글 수 집계', 80, 566);

// 서버로 전송
c.toBlob(b => {
  fetch('/save', { method: 'POST', body: b })
    .then(r => r.text())
    .then(t => document.getElementById('msg').textContent = t)
    .catch(e => document.getElementById('msg').textContent = '전송 실패: ' + e.message);
}, 'image/png');
<\/script></body></html>`;

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/save') {
    const chunks = [];
    req.on('data', (d) => chunks.push(d));
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      fs.writeFileSync(OUT, buf);
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('저장 완료');
      console.log('생성: ' + OUT + '  (' + (buf.length / 1024).toFixed(0) + 'KB)');
      setTimeout(() => { server.close(); process.exit(0); }, 300);
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(PAGE);
});

server.listen(PORT, () => {
  console.log('브라우저로 http://localhost:' + PORT + ' 에 접속하면 og.png 가 만들어집니다.');
});
