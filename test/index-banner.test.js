// public/index.html 쿠팡 다이나믹배너 삽입 검증 (외부 패키지 없음: node --test)
// 실행: node --test test/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

test('다이나믹배너 자리표시자 문구가 남아 있지 않다', () => {
  assert.equal(html.includes('다이나믹배너 자리'), false);
  assert.equal(html.includes('붙여넣으세요'), false);
  assert.equal(html.includes('banner-slot'), false);
});

test('쿠팡 파트너스 다이나믹배너 설정(트래킹 코드·PC/모바일 ID·크기)이 들어 있다', () => {
  assert.match(html, /https:\/\/ads-partners\.coupang\.com\/g\.js/);
  assert.match(html, /trackingCode:\s*'AF2918695'/);
  assert.match(html, /template:\s*'carousel'/);
  assert.match(html, /desktop:\s*\{\s*id:\s*1031751,\s*width:\s*1040,\s*height:\s*84\s*\}/);
  assert.match(html, /mobile:\s*\{\s*id:\s*1031752,\s*width:\s*680,\s*height:\s*140\s*\}/);
});

test('가격에 일반가 라벨과 "와우"한 특가 확인 배지·섹션 슬로건이 있고, 임의 할인율 숫자는 없다', () => {
  assert.match(html, /'일반가'/);
  assert.match(html, /'"와우"한 특가 확인 →'/);
  assert.match(html, /'일반가격보다 얼마나 싼지 확인하러 가볼까요\?\?'/);
  // 이전 문구가 남아 있지 않다
  assert.equal(html.includes('와우특가 🔥'), false);
  assert.equal(html.includes('일반가격은 이렇지만'), false);
  assert.equal(html.includes('하는 가격 →'), false);
  // 공식 API 에 정가·할인율이 없으므로 할인율을 계산·표시하는 코드/문구를 두지 않는다.
  assert.equal(/discount|originalPrice|listPrice|salePrice/i.test(html), false);
  const script = html.slice(html.lastIndexOf('<script>'));
  assert.equal(script.includes('%'), false);   // JS 에서 % 를 만들지 않는다
});

test('g.js 는 컨테이너(container) 지정으로 한 번만 마운트하고, 재렌더 때 배너 노드를 유지한다', () => {
  assert.match(html, /container:\s*bannerInner/);
  assert.match(html, /if \(bannerEl\) return bannerEl;/);          // 배너 컨테이너는 한 번만 생성
  assert.match(html, /if \(window\.PartnersCoupang && window\.PartnersCoupang\.G\) return Promise\.resolve\(\);/);
  assert.match(html, /function observeBanner\(\)/);
  assert.match(html, /bannerEl\.style\.order = '3'/);
  assert.match(html, /if \(coupangScriptPromise\) return coupangScriptPromise;/);
});
