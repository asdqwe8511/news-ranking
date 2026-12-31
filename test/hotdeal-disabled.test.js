'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
test('hotdeal disabled: scheduled and local collection do not call the collector', () => {
  const workflow = read('.github/workflows/update.yml');
  assert.doesNotMatch(workflow, /run:\s*node collect-coupang|deals-cache-|COUPANG_ACCESS_KEY/);
  assert.match(workflow, /run:\s*node collect.js/);
  assert.match(workflow, /run:\s*node build-pages.js/);
  assert.match(workflow, /schedule:/);
  assert.doesNotMatch(read('server.js'), /collectDeals|require\('\.\/collect-coupang'\)/);
});
test('old hotdeal hash routes to news; market and favorite hashes stay intact', () => {
  const html = read('public/index.html');
  const fn = html.match(/function viewFromHash\(h\)\{[\s\S]*?\n\}/)[0];
  const route = vm.runInNewContext(fn + '\nviewFromHash');
  assert.equal(route(''), 'news');
  assert.equal(route('#hotdeal'), 'news');
  assert.equal(route('#market'), 'market');
  assert.equal(route('#fav'), 'fav');
});
test('old deal cache is never published, market and issues feed are built', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'hotdeal-off-'));
  try {
    for (const file of ['build-pages.js','market-core.js','public/index.html','public/issues.json']) {
      const dest = path.join(temp,file);
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      fs.copyFileSync(path.join(root,file),dest);
    }
    fs.mkdirSync(path.join(temp,'data'));
    fs.writeFileSync(path.join(temp,'data/deals.json'), JSON.stringify({updatedAt:'2026-12-30',items:[{name:'old product',productId:'old'}]}));
    fs.writeFileSync(path.join(temp,'data/news.json'), JSON.stringify({updatedAt:'2026-12-31T00:00:00Z',count:1,sections:['경제'],presses:['뉴스'],items:[{title:'코스피 급락',press:'뉴스',section:'경제',url:'https://example.com/'}]}));
    execFileSync(process.execPath,['build-pages.js'],{cwd:temp,stdio:'pipe'});
    const deals = JSON.parse(fs.readFileSync(path.join(temp,'site/deals.json')));
    assert.equal(deals.disabled,true);
    assert.equal(deals.items.length,0);
    assert.equal(JSON.parse(fs.readFileSync(path.join(temp,'site/news.json'))).count,1);
    assert.ok(Array.isArray(JSON.parse(fs.readFileSync(path.join(temp,'site/market.json'))).issues));
    assert.deepEqual(fs.readFileSync(path.join(temp,'site/issues.json')),fs.readFileSync(path.join(root,'public/issues.json')));
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
});
