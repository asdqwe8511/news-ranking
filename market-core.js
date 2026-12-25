// 💸 돈·시장 속보 — 뉴스 수집 결과(news.json)에서 주식·원자재·코인·환율·금리 이슈를 골라
// 비슷한 사건을 묶어 "몇 곳이 동시에 보도했는지"로 급상승 순위를 만드는 순수 JS 모듈.
//
// AI 토큰 0개 · 외부 네트워크 0회 · 외부 패키지 0개. build-pages.js(정적 배포)와 server.js(로컬)가
// 같은 함수를 쓴다. 화면(public/index.html)은 이 결과(market.json)를 받아서 그리기만 한다.
'use strict';

const CATEGORIES = ['주식', '원자재', '코인', '환율·금리'];
const SCENARIO_LAB_URL = 'https://scenario-lab.pages.dev/';

// ── 제목 정리 ─────────────────────────────────────────────────────────
function decodeEntities(s) {
  return String(s || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ''; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(Number(d)); } catch { return ''; } })
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

// 비교용 제목: HTML 엔티티 복원 → 대괄호 꼬리표([단독]·[종목Pick] 등) 제거 → 인용부호/기호 제거
// → 같은 뜻의 줄임말을 한 가지로 통일 → 소문자.
// (표시용 제목은 원본을 그대로 쓴다. 이 함수는 유사도 비교에만 쓴다.)
function normalizeTitle(title) {
  let s = decodeEntities(title);
  s = s.replace(/\[[^\]]*\]/g, ' ');
  s = s.replace(/[“”‘’"'`·…‥⋯〜~!?.,:;()\[\]{}<>\/\\|@#$%^&*_+=—–\-]/g, ' ');
  s = s.replace(/삼전닉스|삼전(?!자)/g, '삼성전자');
  s = s.replace(/美\s*증시|미국\s*증시|미\s*증시|뉴욕\s*증시/g, '뉴욕증시');
  s = s.replace(/\s+/g, ' ').trim().toLowerCase();
  return s;
}

// 공백을 뺀 문자열의 글자 2-gram 집합 (한국어 조사 변화에 강하다)
function bigrams(str) {
  const s = String(str || '').replace(/\s+/g, '');
  const out = new Set();
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
  return out;
}

// 제목 하나를 비교용 특징(bag)으로: 글자 2-gram + 단어(2글자 이상, 가중 2배)
function features(title) {
  const norm = normalizeTitle(title);
  const bag = new Map();
  for (const g of bigrams(norm)) bag.set(g, (bag.get(g) || 0) + 1);
  for (const tok of norm.split(/\s+/)) {
    if (tok.length < 2) continue;
    const k = 'T:' + tok;
    bag.set(k, (bag.get(k) || 0) + 2);
  }
  return bag;
}

// 전체 뉴스 제목에서 글자 2-gram 의 문서빈도(df)를 세어 IDF 를 만든다.
// 흔한 말(증시·주식…)은 낮게, 드문 말(국민연금·산타랠리…)은 높게 — 같은 사건을 가려내는 핵심.
function buildIdf(titles) {
  const list = (titles || []).map(normalizeTitle);
  const df = new Map();
  for (const t of list) for (const g of bigrams(t)) df.set(g, (df.get(g) || 0) + 1);
  const N = list.length || 1;
  const idf = new Map();
  for (const [g, n] of df) idf.set(g, Math.log((N + 1) / (n + 0.5)));
  idf.default = Math.log(N + 1); // 처음 보는 2-gram 은 가장 드문 것으로 본다
  return idf;
}

function weightOf(g, tf, idf) {
  const v = idf && typeof idf.get === 'function' ? (idf.has(g) ? idf.get(g) : idf.default) : 1;
  return (1 + Math.log(tf)) * v;
}

// 두 제목의 유사도 0~1: IDF 가중 겹침 계수 (공유한 가중치² / 더 작은 쪽의 전체 가중치²).
//   짧은 제목이 긴 제목에 거의 그대로 담겨 있으면 1 에 가깝고,
//   흔한 단어만 겹치면 낮다.
function titleSimilarity(a, b, idf) {
  if (normalizeTitle(a) === normalizeTitle(b)) return 1;
  const A = features(a), B = features(b);
  let normA = 0, normB = 0;
  for (const [g, tf] of A) { const w = weightOf(g, tf, idf); normA += w * w; }
  for (const [g, tf] of B) { const w = weightOf(g, tf, idf); normB += w * w; }
  const small = normA <= normB ? A : B;
  const other = small === A ? B : A;
  let shared = 0;
  for (const [g, tf] of small) {
    if (!other.has(g)) continue;
    const w = weightOf(g, tf, idf);
    shared += w * w;
  }
  const denom = Math.min(normA, normB);
  return denom > 0 ? shared / denom : 0;
}

// ── 카테고리 분류 ─────────────────────────────────────────────────────
// 각 규칙은 제목에 한 번이라도 걸리면 가중치를 더한다 (규칙당 1회).
// 점수가 가장 높은 카테고리가 이기고, 2점 미만이면 시장 이슈가 아니다.
const RULES = {
  '코인': [
    [/비트코인|btc(?!\w)|이더리움|\beth\b|리플(?!리|레|이)|xrp|솔라나|도지코인|테더|usdt|스테이블코인|가상자산|디지털자산|가상화폐|알트코인|밈코인|업비트|빗썸|바이낸스|코인베이스|온체인|디파이|\bnft\b|반감기|스테이킹/i, 4],
    [/코인/, 3],
    [/블록체인|가상자산법|디지털자산법|\bico\b|토큰증권|\bsto\b/i, 2],
  ],
  '원자재': [
    [/금값|금 시세|금시세|국제 금|국제금|금 가격|금가격|금 사들|금 사재기|금 매입|금 매수|순금|골드바|금 1돈|금 한 돈|(?<![0-9])24k|18k/i, 4],
    [/유가(?!족)|국제유가|wti|브렌트|원유|천연가스/i, 4],
    [/리튬|구리값|구리 값|구리 가격|구리 시세|구리 선물|니켈|알루미늄|희토류|우라늄|은값|은 시세|비철금속/i, 3],
    [/곡물|밀값|옥수수값|대두값|원당|커피값|코코아값|원자재/i, 3],
    [/금은방|금 수요|금 공급|실물 금|금 실물|금테크|금 적립|금 모으|(?<!계약|보증|선수|잔|납입|분양|중도)금으로/, 3],
  ],
  '환율·금리': [
    [/환율|원달러|원·달러|원\/달러|달러·원|달러-원|달러 환율|엔화|엔저|엔고|위안화|유로화|달러 인덱스|달러인덱스|환테크|외환보유|외환시장|달러화|환헤지/, 3],
    [/연준|연방준비제도|\bfed\b|피벗|국채|채권(?!추심|징수)|양적긴축|양적완화|통화정책|통안증권|통화량/, 3],
    [/기준금리|금리 인상|금리 인하|금리 동결|금리인상|금리인하|금리동결|금리/, 2],
    [/소비자물가|\bcpi\b|\bpce\b|근원물가|긴축/, 2],
    [/물가|수익률/, 1],
    [/(?<![0-9조억만천백])달러(?:,|\s|로|당|값|가치|강세|약세|상승|하락|뛰|올랐|오른|내린|환율)/, 2],
  ],
  '주식': [
    [/코스피|코스닥|코스피200|(?<!대장|우량|성장|가치|개별|테마|종목|지주|대표|알짜|대형|중소형|반도체)주가|주식(?!회사)|종목|증시|배당(?!\s*$)|배당락|배당금|(?<!빙)상장|공모주|\bipo\b|시총|시가총액|(?<!민)(?<!대)주주|최대주주|자사주|목표주가|목표가|투자의견|상한가|하한가|공매도|테마주|급등주|유상증자|무상증자|액면분할|전환사채|지주사|지주회사|반도체주|2차전지주|바이오주|로봇주|원전주|방산주|월가|나스닥|다우존스|다우 지수|s&p ?500|뉴욕증시|뉴욕 증시|미국 증시|美 증시|미 증시|산타랠리|산타 랠리|어닝시즌|블랙록|버크셔|버핏|개미들|개미 투자|개미는|개미가|개미의|외국인·개미|개인투자자|외국인 투자자|기관 투자자|주식시장|증시 전망|매수 추천|\bmsci\b|모건스탠리/i, 3],
    [/실적 발표|영업이익|어닝|분기 실적|가이던스/i, 2],
  ],
};

// 회사명은 그것만으로는 시장 이슈로 보지 않는다. 주가 흐름을 말하는 표현이 함께 있을 때만 보탠다.
const COMPANIES = /삼성전자|sk하이닉스|하이닉스|삼전닉스|삼전|현대차|기아|테슬라|엔비디아|애플|마이크로소프트|메타|알파벳|아마존|넷플릭스|인텔|\bamd\b|tsmc|퀄컴|브로드컴|asml|마이크론|팔란티어|오라클|lg에너지솔루션|lg엔솔|삼성바이오로직스|셀트리온|한화에어로스페이스|두산에너빌리티|hd현대|포스코|posco|naver|카카오|kb금융|신한지주|하나금융|우리금융|메리츠|삼성생명|삼성화재|한국전력|한전|sk이노베이션|lg화학|삼성sdi|삼성물산|현대모비스|현대건설|한국항공우주|한화시스템|lig넥스원|현대로템|레인보우로보틱스|두산로보틱스|아모레퍼시픽|lg생활건강|오리온|농심|cj제일제당|kt&g|\bkt\b|sk텔레콤|lg유플러스|sk바이오사이언스|안랩|펄어비스|엔씨소프트|크래프톤|하이브|에코프로|포스코퓨처엠|엘앤에프|한미반도체|db하이텍|sk스퀘어|lg전자|한미약품|유한양행|알테오젠|hlb|이마트|신세계/i;
const STOCK_CONTEXT = /반토막|고점 대비|신저가|신고가|불기둥|상승세|하락세|매수|매도|목표가|시총|급등|급락|반등|랠리|강세|약세/;

function scoresOf(title) {
  const t = String(title || '');
  const scores = {};
  for (const cat of CATEGORIES) {
    let s = 0;
    for (const [re, w] of RULES[cat]) if (re.test(t)) s += w;
    scores[cat] = s;
  }
  if (COMPANIES.test(t) && STOCK_CONTEXT.test(t)) scores['주식'] += 2;
  return scores;
}

// 제목 하나의 카테고리. 시장 이슈가 아니면 null.
function classify(title) {
  const scores = scoresOf(title);
  let best = null, bestScore = 0;
  for (const cat of CATEGORIES) {
    if (scores[cat] > bestScore) { bestScore = scores[cat]; best = cat; }
  }
  return bestScore >= 2 ? best : null;
}

// ── 시각 ──────────────────────────────────────────────────────────────
// 네이버가 주는 상대 시각 문자열("25분전", "1시간전", "1일전")을 수집 시각 기준 타임스탬프로 바꾼다.
function parseTimeLabel(label, updatedAtMs) {
  const m = String(label || '').trim().match(/^(\d+)\s*(초|분|시간|일|주|개월)\s*전$/);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = { '초': 1000, '분': 60000, '시간': 3600000, '일': 86400000, '주': 7 * 86400000, '개월': 30 * 86400000 }[m[2]];
  return updatedAtMs - n * unit;
}

function itemTimeMs(item, updatedAtMs) {
  const t = parseTimeLabel(item && item.time, updatedAtMs);
  if (t != null) return t;
  const fs = Number(item && item.firstSeen);
  if (Number.isFinite(fs) && fs > 0) return Math.min(fs, updatedAtMs);
  return updatedAtMs;
}

// ── 급상승 점수 ───────────────────────────────────────────────────────
// 언론사 수(동시 보도)가 핵심, 최신일수록·댓글이 많을수록 가산.
//   10 × 언론사 수 + 최신 가중(18시간 동안 0~12점) + 반응 가중(log10(댓글+1)×5, 최대 15점)
function heatScore(pressCount, ageHours, comments) {
  const p = Math.max(0, Number(pressCount) || 0);
  const age = Math.max(0, Number(ageHours) || 0);
  const c = Math.max(0, Number(comments) || 0);
  const recency = Math.round(12 * Math.max(0, 1 - age / 18));
  const buzz = Math.min(15, Math.round(Math.log10(1 + c) * 5));
  return p * 10 + recency + buzz;
}

// 같은 사건으로 묶는 제목 유사도 임계값 (실데이터 973건으로 조정: 2026-12-25)
const CLUSTER_THRESHOLD = 0.25;

// ── 이슈 군집화 ───────────────────────────────────────────────────────
function buildMarketData(news, opts) {
  opts = opts || {};
  const updatedAtMs = Date.parse(news && news.updatedAt) || Number(opts.now) || 0;
  const threshold = opts.threshold != null ? Number(opts.threshold) : CLUSTER_THRESHOLD;
  const items = (news && Array.isArray(news.items)) ? news.items : [];
  const idf = buildIdf(items.map(i => i && i.title).filter(Boolean));

  const entries = [];
  for (const it of items) {
    if (!it || !it.title) continue;
    const category = classify(it.title);
    if (!category) continue;
    entries.push({
      title: String(it.title),
      url: /^https?:\/\//i.test(String(it.url || '')) ? String(it.url) : '',
      press: String(it.press || ''),
      category,
      at: itemTimeMs(it, updatedAtMs),
      comments: Math.max(0, Number(it.commentCount) || 0),
      hot: Number(it.hotScore) || 0,
    });
  }

  // 단일 연결(single-link) 군집화: 유사도가 임계값 이상인 기사끼리 이어 하나의 사건으로 묶는다.
  //   (온라인 탐욕 병합은 기사 순서에 따라 결과가 달라져서 쓰지 않는다)
  const parent = entries.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const union = (i, j) => { const a = find(i), b = find(j); if (a !== b) parent[b] = a; };
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      if (find(i) === find(j)) continue;
      if (titleSimilarity(entries[i].title, entries[j].title, idf) >= threshold) union(i, j);
    }
  }

  const issue = (m) => {
    // 대표 기사: 무리 안에서 다른 기사들과 가장 비슷한(가운데에 있는) 기사, 동점이면 관심도 높은 쪽
    let rep = m[0], repScore = -1;
    for (const a of m) {
      let sum = 0;
      for (const b of m) if (a !== b) sum += titleSimilarity(a.title, b.title, idf);
      const sc = sum + a.hot / 1000;
      if (sc > repScore) { repScore = sc; rep = a; }
    }
    const presses = [];
    const seen = new Set();
    for (const a of m) {
      if (a.press && !seen.has(a.press)) { seen.add(a.press); presses.push(a.press); }
    }
    const latestAt = Math.max.apply(null, m.map(a => a.at));
    const comments = m.reduce((s, a) => s + a.comments, 0);
    const ageHours = Math.max(0, (updatedAtMs - latestAt) / 3600000);
    const pressCount = presses.length || 1;
    return {
      category: rep.category,
      title: rep.title,
      url: rep.url,
      press: rep.press,
      pressCount,
      presses,
      articleCount: m.length,
      latestAt: new Date(latestAt).toISOString(),
      comments,
      heatScore: heatScore(pressCount, ageHours, comments),
      articles: m
        .slice()
        .sort((a, b) => (b.at - a.at) || (b.hot - a.hot))
        .map(a => ({ title: a.title, url: a.url, press: a.press })),
    };
  };

  const groups = new Map();
  entries.forEach((e, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(e);
  });
  const issues = [...groups.values()].map(issue);

  // 급상승순 기본 정렬 (동점이면 최신, 그 다음 언론사 수)
  issues.sort((a, b) => (b.heatScore - a.heatScore) || (Date.parse(b.latestAt) - Date.parse(a.latestAt)) || (b.pressCount - a.pressCount));

  const counts = {};
  for (const cat of CATEGORIES) counts[cat] = 0;
  for (const i of issues) counts[i.category]++;
  counts['전체'] = CATEGORIES.reduce((s, c) => s + counts[c], 0);
  counts['기사'] = entries.length;

  return {
    updatedAt: news && news.updatedAt ? news.updatedAt : null,
    totalNews: items.length,
    marketItemCount: entries.length,
    issueCount: issues.length,
    categories: CATEGORIES.slice(),
    counts,
    scenarioLabUrl: SCENARIO_LAB_URL,
    issues,
  };
}

module.exports = {
  CATEGORIES, SCENARIO_LAB_URL, CLUSTER_THRESHOLD,
  decodeEntities, normalizeTitle, bigrams, buildIdf, titleSimilarity,
  classify, scoresOf, parseTimeLabel, itemTimeMs, heatScore, buildMarketData,
};
