// 한국 뉴스 실시간 인기(조회순) 수집기
// 소스: 네이버 뉴스 랭킹(많이 본 = 조회순) + 댓글 많은 순 + 섹션별 최신 + 실제 댓글수 API
'use strict';
const fs = require('fs');
const path = require('path');

const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
};
const DATA_DIR = path.join(__dirname, 'data');
const OUT = path.join(DATA_DIR, 'news.json');
const PREV = path.join(DATA_DIR, 'prev.json');

const SECTIONS = {
  100: '정치', 101: '경제', 102: '사회',
  103: '생활/문화', 104: '세계', 105: 'IT/과학',
};

// 네이버 세부 분야(sid1/sid2). 큰 분야만으로는 여행·요리 같은 관심사가 묻혀서 따로 뽑는다.
// 여러 코드를 같은 이름에 묶어도 된다 (증권+금융 -> 재테크).
const SUBSECTIONS = [
  ['101/258', '재테크'],    // 증권
  ['101/259', '재테크'],    // 금융
  ['101/260', '부동산'],
  ['103/237', '여행'],      // 여행/레저
  ['103/238', '요리'],      // 음식/맛집
  ['103/241', '건강'],      // 건강정보
  ['103/376', '패션/뷰티'],
  ['103/239', '자동차'],    // 자동차/시승기
  ['103/245', '리빙'],      // 생활문화 일반
];
// 세부 분야는 페이지당 140건씩 나온다. 전부 담으면 댓글 조회가 과해져 상위만 쓴다.
const SUB_LIMIT = 30;

// 화면 드롭다운에 보일 순서 (여기 없는 이름은 뒤에 붙는다)
const SECTION_ORDER = [
  '정치', '경제', '재테크', '부동산', '사회', '세계', 'IT/과학',
  '연예', '스포츠', '여행', '요리', '건강', '패션/뷰티', '자동차', '리빙',
  '생활/문화', '기타',
];
// 댓글 API templateId -> 섹션명
const TPL_SECTION = {
  politics: '정치', economy: '경제', society: '사회',
  life: '생활/문화', world: '세계', it: 'IT/과학', science: 'IT/과학',
  entertain: '연예', sports: '스포츠',
};

async function getText(url, charset) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(String(r.status));
  const buf = Buffer.from(await r.arrayBuffer());
  return new TextDecoder(charset || 'utf-8').decode(buf);
}

function clean(s) {
  return s.replace(/<[^>]+>/g, '')
    .replace(/&quot;|&#034;/g, '"').replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
}

// 이미지 URL 안에 남아 있는 HTML 엔티티(&#x3D; 등)를 되돌린다
function fixUrl(u) {
  return u.replace(/&#x3D;/gi, '=').replace(/&#x26;|&amp;/gi, '&').replace(/&#x3F;/gi, '?')
    .replace(/type=nf\d+_\d+/, 'type=nf220_150'); // 랭킹 페이지의 70x70 대신 큰 썸네일로

}

// ---- 랭킹 페이지(euc-kr): 언론사 카드 단위로 언론사명 + 사내 순위 + 기사 ----
function parseRanking(html) {
  const out = [];
  const cards = html.split('<div class="rankingnews_box">').slice(1);
  for (const card of cards) {
    const pm = card.match(/<strong class="rankingnews_name">([^<]*)<\/strong>/);
    if (!pm) continue;
    const press = clean(pm[1]);
    const body = card.split('</ul>')[0];
    const re = /<em class="list_ranking_num">(\d+)<span[\s\S]*?<a href="(https:\/\/n\.news\.naver\.com\/article\/(\d+)\/(\d+))[^"]*"[^>]*class="list_title[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = re.exec(body))) {
      out.push({ rank: +m[1], url: m[2], oid: m[3], aid: m[4], title: clean(m[5]), press });
    }
  }
  return out;
}

// 랭킹 페이지에서 썸네일/시간 보강
function parseRankExtras(html) {
  const times = {}, imgs = {};
  let m;
  const reT = /article\/(\d+)\/(\d+)[^"]*"[^>]*class="list_title[^"]*"[\s\S]{0,600}?<span class="list_time">([^<]*)<\/span>/g;
  while ((m = reT.exec(html))) times[m[1] + '_' + m[2]] = clean(m[3]);
  const reI = /article\/(\d+)\/(\d+)[^"]*"[^>]*class="list_img[^"]*"[\s\S]{0,800}?<img[^>]+src="([^"]+)"/g;
  while ((m = reI.exec(html))) imgs[m[1] + '_' + m[2]] = fixUrl(m[3]);
  return { times, imgs };
}

// ---- 섹션 페이지(utf-8): 최신 기사 ----
function parseSection(html, sectionName) {
  const out = [];
  // 기사 블록 단위로 잘라서(sa_item) 제목/언론사/시간을 각각 뽑는다
  const blocks = html.split(/<li class="sa_item[^"]*">|<div class="sa_item[^"]*">/).slice(1);
  for (const b of blocks) {
    const link = b.match(/n\.news\.naver\.com\/mnews\/article\/(\d+)\/(\d+)/);
    if (!link) continue;
    const t = b.match(/<strong class="sa_text_strong">([\s\S]*?)<\/strong>/);
    if (!t) continue;
    const p = b.match(/<div class="sa_text_press">([^<]*)<\/div>/);
    const d = b.match(/<b>([^<]*)<\/b>/);
    const img = b.match(/<img[^>]+(?:data-src|src)="(https:\/\/[^"]+)"/);
    out.push({
      oid: link[1], aid: link[2], title: clean(t[1]),
      press: p ? clean(p[1]) : '', time: d ? clean(d[1]) : '',
      image: img ? fixUrl(img[1]) : '', section: sectionName,
      url: 'https://n.news.naver.com/article/' + link[1] + '/' + link[2],
    });
  }
  return out;
}

// ---- 실제 댓글수 + 섹션 (네이버 cbox: 공개된 유일한 실측 참여 지표) ----
async function fetchEngagement(oid, aid) {
  const url = 'https://apis.naver.com/commentBox/cbox/web_naver_list_jsonp.json'
    + '?ticket=news&pool=cbox5&_callback=cb&lang=ko&country=KR'
    + '&objectId=news' + oid + '%2C' + aid + '&pageSize=1&indexSize=1&page=1&sort=NEW';
  const r = await fetch(url, { headers: { ...UA, Referer: 'https://n.news.naver.com/article/' + oid + '/' + aid } });
  const j = JSON.parse((await r.text()).replace(/^\s*cb\(/, '').replace(/\);?\s*$/, ''));
  const c = j && j.result && j.result.count;
  const list = j && j.result && j.result.commentList;
  const tpl = (list && list[0] && list[0].templateId) || '';
  const key = tpl.split('_')[1];
  return { total: (c && c.total) || 0, section: TPL_SECTION[key] || '' };
}

async function pool(items, size, fn) {
  const res = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (i < items.length) {
      const k = i++;
      try { res[k] = await fn(items[k]); } catch { res[k] = null; }
    }
  }));
  return res;
}

async function main() {
  const t0 = Date.now();
  const byId = new Map();
  const times = {}, imgs = {};

  const get = (r) => {
    const id = r.oid + '_' + r.aid;
    if (!byId.has(id)) {
      byId.set(id, {
        id, url: r.url, oid: r.oid, aid: r.aid, title: r.title, press: r.press,
        section: r.section || '', time: r.time || '',
        viewRank: null, commentRank: null, rankScore: 0, ranked: false,
        secRank: 0,
      });
    }
    return byId.get(id);
  };

  // 분야는 구체적인 출처가 이긴다.
  //   3 세부 분야(여행/요리…)  2 댓글 API 분류(연예/스포츠를 알 수 있는 유일한 경로)
  //   1 큰 분야 페이지          0 미지정
  const setSection = (a, name, rank) => {
    if (name && rank > a.secRank) { a.section = name; a.secRank = rank; }
  };

  // 1) 많이 본 뉴스 = 조회순
  const rankPages = [
    ['https://news.naver.com/main/ranking/popularDay.naver', 'view'],
    ['https://news.naver.com/main/ranking/popularMemo.naver', 'comment'],
  ];
  for (const [url, kind] of rankPages) {
    let html;
    try { html = await getText(url, 'euc-kr'); }
    catch (e) { console.error('  ! ' + kind + ' 랭킹 실패: ' + e.message); continue; }
    const ex = parseRankExtras(html);
    Object.assign(times, ex.times); Object.assign(imgs, ex.imgs);
    const rows = parseRanking(html);
    console.log('  랭킹(' + (kind === 'view' ? '조회순' : '댓글순') + ') ' + rows.length + '건');
    for (const r of rows) {
      const a = get(r);
      a.ranked = true;
      const pts = Math.max(0, 6 - r.rank); // 언론사 내 1위=5 ... 5위=1
      if (kind === 'view') {
        a.viewRank = a.viewRank == null ? r.rank : Math.min(a.viewRank, r.rank);
        a.rankScore += pts * 4;
      } else {
        a.commentRank = a.commentRank == null ? r.rank : Math.min(a.commentRank, r.rank);
        a.rankScore += pts * 2;
      }
    }
  }

  // 2) 섹션별 최신 기사 (커버리지 확보)
  for (const sid of Object.keys(SECTIONS)) {
    const name = SECTIONS[sid];
    let html;
    try { html = await getText('https://news.naver.com/section/' + sid); }
    catch (e) { console.error('  ! 섹션 ' + name + ' 실패: ' + e.message); continue; }
    const rows = parseSection(html, name);
    console.log('  섹션 ' + name.padEnd(7) + ' ' + rows.length + '건');
    for (const r of rows) {
      const a = get(r);
      setSection(a, name, 1);
      if (!a.time) a.time = r.time;
      if (!a.press && r.press) a.press = r.press;
      if (!imgs[a.id] && r.image) imgs[a.id] = r.image;
    }
  }

  // 2-2) 세부 분야 (여행·요리·재테크 등) — 상위 SUB_LIMIT 건씩만
  for (const [code, name] of SUBSECTIONS) {
    let html;
    try { html = await getText('https://news.naver.com/breakingnews/section/' + code); }
    catch (e) { console.error('  ! 세부 ' + name + ' 실패: ' + e.message); continue; }
    const rows = parseSection(html, name).slice(0, SUB_LIMIT);
    console.log('  세부 ' + name.padEnd(7) + ' ' + rows.length + '건');
    for (const r of rows) {
      const a = get(r);
      setSection(a, name, 3);
      if (!a.time) a.time = r.time;
      if (!a.press && r.press) a.press = r.press;
      if (!imgs[a.id] && r.image) imgs[a.id] = r.image;
    }
  }

  const list = [...byId.values()];
  for (const a of list) {
    if (!a.time && times[a.id]) a.time = times[a.id];
    a.image = imgs[a.id] || '';
  }
  console.log('중복 제거 후 ' + list.length + '건');

  // 3) 실제 댓글수 + 섹션 보정
  const eng = await pool(list, 15, (a) => fetchEngagement(a.oid, a.aid));
  list.forEach((a, i) => {
    a.commentCount = (eng[i] && eng[i].total) || 0;
    // 연예·스포츠는 전용 페이지가 JS로 그려져 긁을 수 없어, 이 분류값이 유일한 경로다
    if (eng[i] && eng[i].section) setSection(a, eng[i].section, 2);
    if (!a.section) a.section = '기타';
  });

  // 4) 직전 스냅샷 대비 증감 -> 실시간 상승세
  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(PREV, 'utf8')); } catch {}
  const now = Date.now();
  for (const a of list) {
    const p = prev[a.id];
    a.firstSeen = (p && p.firstSeen) || now;
    // 직전 값이 0이면 "댓글이 없었다"가 아니라 "아직 못 쟀다"인 경우가 많다.
    // 그걸 증가분으로 세면 측정 공백이 급상승으로 둔갑한다.
    a.deltaComment = (p && p.commentCount > 0) ? Math.max(0, a.commentCount - p.commentCount) : 0;
    a.prevRank = (p && p.overallRank) || null;
    a.isNew = !p;
    const ageMin = Math.max(1, (now - a.firstSeen) / 60000);
    a.hotScore = Math.round(
      a.rankScore                               // 조회/댓글 랭킹 진입 점수
      + Math.log10(a.commentCount + 1) * 25     // 누적 참여량
      + Math.min(a.deltaComment, 40) * 1.5      // 급상승분 (한 건이 순위를 독식하지 않게 상한)
      + (ageMin < 180 ? (180 - ageMin) / 8 : 0) // 신선도
    );
  }

  list.sort((a, b) => b.hotScore - a.hotScore || b.commentCount - a.commentCount);
  list.forEach((a, i) => {
    a.overallRank = i + 1;
    a.rankDelta = a.prevRank ? a.prevRank - a.overallRank : null;
  });

  const snap = {};
  for (const a of list) snap[a.id] = { commentCount: a.commentCount, firstSeen: a.firstSeen, overallRank: a.overallRank };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(PREV, JSON.stringify(snap));
  fs.writeFileSync(OUT, JSON.stringify({
    updatedAt: new Date().toISOString(),
    count: list.length,
    rankedCount: list.filter(a => a.ranked).length,
    presses: [...new Set(list.map(a => a.press))].filter(Boolean).sort(),
    // 화면 드롭다운이 그대로 쓰도록 정해진 순서로 내보낸다
    sections: (() => {
      const has = new Set(list.map(a => a.section).filter(Boolean));
      const known = SECTION_ORDER.filter(s => has.has(s));
      const rest = [...has].filter(s => !SECTION_ORDER.includes(s)).sort();
      return known.concat(rest);
    })(),
    items: list,
  }));

  console.log('완료: ' + list.length + '건 (랭킹 진입 ' + list.filter(a => a.ranked).length + '건), ' + ((Date.now() - t0) / 1000).toFixed(1) + '초');
  list.slice(0, 5).forEach(a =>
    console.log('  ' + a.overallRank + '. [' + a.press + '/' + a.section + '] ' + a.title.slice(0, 32) + ' · 댓글 ' + a.commentCount + ' · ' + a.hotScore + '점'));
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { main };
