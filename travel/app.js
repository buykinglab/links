/**
 * 상훈이 여행 앱 (정적 PWA) — app.js
 * 데이터는 data/ 아래 JSON. 개인 상태(체크·찜·메모·증권번호·내가 담은 장소)는 localStorage.
 * 서버는 없다. 동기화는 sync.js 가 선택적으로 담당. 장소 검색은 search.js(OpenStreetMap).
 */
'use strict';

const $ = function (id) { return document.getElementById(id); };

/* 장소 카테고리를 화면 필터 단위로 묶습니다. 데이터에 새 카테고리가 생기면 자동으로 탭이 붙습니다. */
const GROUPS = [
  { key: '맛집', label: '맛집', cats: ['맛집'] },
  { key: '카페', label: '카페', cats: ['카페'] },
  { key: '쇼핑', label: '쇼핑', cats: ['쇼핑', '쇼핑몰'] },
  { key: '쇼핑템', label: '쇼핑템', cats: ['쇼핑템', '쇼핑할것', '기념품'] },
  { key: '마사지', label: '마사지', cats: ['마사지'] },
  { key: '관광', label: '관광', cats: ['관광', '액티비티'] },
  { key: '다이빙', label: '다이빙', cats: ['다이빙'] },
  { key: '응급·약국', label: '응급·약국', cats: ['응급병원', '약국', '병원', '응급실'] },
  { key: '환전·ATM', label: '환전·ATM', cats: ['환전', 'ATM', '은행'] }
];

/* 찾기 패널의 검색 카테고리 (search.js 의 키) */
const SCATS = [['', '전체'], ['맛집', '맛집'], ['카페', '카페'], ['쇼핑', '쇼핑·몰'],
  ['마사지', '마사지'], ['관광', '관광·액티비티'], ['다이빙', '다이빙']];

const TABS = [['plan', '일정'], ['places', '장소'], ['find', '찾기'], ['chosen', '찜'],
  ['bag', '준비물'], ['fly', '항공·숙소'], ['sos', '비상']];

const COLOR = { '이동': '#7f9cc9', '다이빙': '#6cc3c1', '맛집': '#d9a066', '마사지': '#b79ad3',
  '쇼핑': '#d98a8a', '쇼핑템': '#d9a3a3', '카페': '#b08b6a', '관광': '#8fbf8a', '응급병원': '#e08a7c',
  '약국': '#c9a0a0', '환전': '#9ab8d9', 'ATM': '#9ab8d9', '휴식': '#8fb3cc', '숙소': '#8a96a3', '자유': '#c9a96e' };
const TZOFF = { ICN: 9, GMP: 9, PUS: 9, CJU: 9, CEB: 8, MNL: 8, TAC: 8, TAG: 8, PPS: 8, USU: 8, DGT: 8, KLO: 8, MPH: 8 };
const CIHOURS = { '7C': 24, 'LJ': 24, 'TW': 24, 'BX': 24, 'RS': 24, 'ZE': 24, 'KE': 48, 'OZ': 48, 'PR': 24, '5J': 48, 'Z2': 48, 'DG': 24 };
const WCODE = { 0: '맑음', 1: '대체로 맑음', 2: '구름 조금', 3: '흐림', 45: '안개', 48: '안개', 51: '이슬비', 53: '이슬비', 55: '이슬비',
  61: '비', 63: '비', 65: '강한 비', 66: '어는 비', 67: '어는 비', 71: '눈', 73: '눈', 75: '많은 눈', 77: '싸락눈',
  80: '소나기', 81: '소나기', 82: '강한 소나기', 85: '눈 소나기', 86: '눈 소나기', 95: '뇌우', 96: '뇌우·우박', 99: '뇌우·우박' };

const S = { idx: null, trip: null, places: null, my: [], items: null, ins: null, state: null, tab: 'plan',
  wx: null, sea: null, err: '', gcat: 'all',
  q: '', qcat: '', qres: [], qbusy: false, qerr: '', qdone: false, exportShow: false, sosSx: 'dcs', sosOpen: false };

/* 다이빙 응급·상해 — 버튼·메일 본문·전화 대본·청구 체크가 모두 이 한 곳의 값을 씁니다.
   g: 'em' 즉시 응급(산소·응급실·핫라인) / 'inj' 일반 다이빙 상해(병원 진료·보험 청구) */
const SX = [
  /* 🚨 즉시 응급 */
  { key: 'dcs', g: 'em', label: '감압병 의심', sub: '관절통 · 저림 · 어지럼',
    en: 'Suspected Decompression Sickness (DCS) - joint pain, numbness, dizziness',
    say: 'suspected decompression sickness, with joint pain, numbness and dizziness',
    ko: '감압병이 의심됩니다. 관절통과 저림, 어지러움이 있습니다.' },
  { key: 'breath', g: 'em', label: '호흡곤란 · 폐 과팽창 의심', sub: '숨이 참 · 흉통',
    en: 'Difficulty Breathing / Suspected Pulmonary Barotrauma - shortness of breath, chest pain',
    say: 'difficulty breathing and chest pain',
    ko: '숨이 차고 가슴이 아픕니다. 폐 과팽창이 의심됩니다.' },
  { key: 'neuro', g: 'em', label: '의식 저하 · 신경 이상', sub: '실신 · 마비 · 말이 어눌',
    en: 'Altered Consciousness / Neurological Symptoms - fainting, weakness or paralysis, slurred speech',
    say: 'reduced consciousness, weakness and slurred speech',
    ko: '의식이 흐려지고 힘이 빠지며 말이 어눌해집니다.' },
  { key: 'inner', g: 'em', label: '귀 · 내이 심한 손상', sub: '출혈 · 진물 · 회전성 어지럼',
    en: 'Severe Ear / Inner Ear Injury - bleeding or discharge from the ear, vertigo, hearing loss',
    say: 'bleeding from my ear, vertigo and hearing loss',
    ko: '귀에서 피나 진물이 나고 어지럼이 심하며 잘 들리지 않습니다.' },
  /* 🩹 일반 다이빙 상해 */
  { key: 'squeeze', g: 'inj', label: '귀 · 부비동 · 마스크 압착', sub: '먹먹함 · 통증 · 코피',
    en: 'Ear / Sinus / Mask Squeeze - pressure pain, muffled hearing, nosebleed',
    say: 'ear and sinus pressure pain with muffled hearing',
    ko: '압력 때문에 귀·부비동이 아프고 소리가 먹먹합니다.' },
  { key: 'trauma', g: 'inj', label: '찢어짐 · 타박상 · 골절', sub: '보트 · 사다리 · 산호 · 장비 외상',
    en: 'Laceration / Contusion / Suspected Fracture - injury from a boat, ladder, coral or dive gear',
    say: 'a cut and bruise with a suspected fracture from a boat, ladder or dive gear',
    ko: '보트·사다리·장비에 부딪혀 베이고 멍들었으며 골절이 의심됩니다.' },
  { key: 'marine', g: 'inj', label: '해양생물 쏘임 · 물림', sub: '해파리 · 성게 · 독성 접촉',
    en: 'Marine Life Sting or Bite - jellyfish, sea urchin or other venomous contact',
    say: 'a sting or bite from marine life such as a jellyfish or sea urchin',
    ko: '해파리·성게 같은 해양생물에 쏘였거나 물렸습니다.' },
  { key: 'tooth', g: 'inj', label: '치아 압착 통증', sub: '바로돈탈지아 — 다이빙 중 치통',
    en: 'Dental Barotrauma (Barodontalgia) - tooth pain caused by pressure while diving',
    say: 'tooth pain caused by pressure while diving',
    ko: '다이빙 중 압력 때문에 치아가 아픕니다(바로돈탈지아).' },
  { key: 'infect', g: 'inj', label: '상해 후 감염 · 바닷물 흡인', sub: '외상 2차 감염 · 오염수 흡인',
    en: 'Infection after an Injury / Seawater Aspiration - infected wound or inhaled contaminated water',
    say: 'an infected wound, and I may have inhaled sea water',
    ko: '상처가 감염되었고 바닷물을 들이마신 것 같습니다.' }
];
/* 예전 버전에서 폰에 저장된 증상 키를 새 키로 옮깁니다. */
const SX_ALIAS = { ear: 'squeeze', other: 'neuro' };
function sxByKey(k) { return SX.filter(function (x) { return x.key === k; })[0] || null; }
function sxKey(k) { const a = SX_ALIAS[k] || k; return sxByKey(a) ? a : ''; }
function sxIsInj(sx) { return !!(sx && sx.g === 'inj'); }
const SOS_TO = 'diveassure@robinassist.com';
const SOS_SUBJECT = '[URGENT] Diving Medical Emergency & Chamber Pre-Authorization Request';
const SOS_SUBJECT_INJ = '[Diving Injury Report] Medical Treatment & Claim Notification';
const SOS_HOTLINE = '+13194483483';
const SOS_HOTLINE_TXT = '+1-319-448-3483';

/* ── 작은 도구 ─────────────────────────────────────────── */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function toast(t) {
  const x = $('toast'); x.textContent = t; x.style.display = 'block';
  clearTimeout(x._t); x._t = setTimeout(function () { x.style.display = 'none'; }, 2200);
}
function ymdToDate(s) { const p = String(s || '').split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
function todayDate() { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
function todayStr() {
  const n = new Date();
  return n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2);
}
function dday(start) { if (!start) return null; return Math.round((ymdToDate(start) - todayDate()) / 86400000); }
function mmdd(s) { const p = String(s || '').split('-'); return p.length === 3 ? (Number(p[1]) + '/' + Number(p[2])) : String(s || ''); }
function weekday(s) {
  const d = ymdToDate(s);
  return isNaN(d.getTime()) ? '' : '일월화수목금토'.charAt(d.getDay());
}
function kstMin(dateStr, hhmm, iata) {
  if (!dateStr || !hhmm) return null;
  const p = dateStr.split('-').map(Number);
  const hm = String(hhmm).split(':').map(Number);
  const off = (TZOFF[iata] != null) ? TZOFF[iata] : 8;
  // 현지 출발 시각 → UTC 분 → 한국(UTC+9) 벽시계 분. fmtMin 이 UTC 필드로 찍으므로 540분을 더한다.
  return Date.UTC(p[0], p[1] - 1, p[2], 0, 0) / 60000 + (hm[0] - off) * 60 + hm[1] + 540;
}
function fmtMin(m) {
  if (m == null) return '';
  const d = new Date(m * 60000);
  const p = function (n) { return ('0' + n).slice(-2); };
  return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
}
function ciHours(code) {
  const a = String(code || '').replace(/\s/g, '').slice(0, 2).toUpperCase();
  return CIHOURS[a] || 24;
}

/* ── 상태(이 기기에만) ─────────────────────────────────── */
function stateKey(id) { return 'tripstate.' + id; }
function myKey(id) { return 'myplaces.' + id; }
function loadState(id) {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(stateKey(id)) || 'null'); } catch (e) { s = null; }
  const base = { checks: {}, picks: {}, memo: '', items: null, flight: {}, insurance: {}, updatedAt: 0 };
  if (!s) return base;
  Object.keys(base).forEach(function (k) { if (s[k] == null) s[k] = base[k]; });
  return s;
}
function saveState() {
  if (!S.trip) return;
  S.state.updatedAt = Date.now();
  try { localStorage.setItem(stateKey(S.trip.id), JSON.stringify(S.state)); } catch (e) {}
  scheduleSync();
}
function loadMy(id) {
  try {
    const a = JSON.parse(localStorage.getItem(myKey(id)) || '[]');
    return Array.isArray(a) ? a : [];
  } catch (e) { return []; }
}
function saveMy() {
  if (!S.trip) return;
  try { localStorage.setItem(myKey(S.trip.id), JSON.stringify(S.my)); } catch (e) { toast('저장 공간이 부족합니다'); }
}

/* ── 데이터 ───────────────────────────────────────────── */
async function loadJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}
async function loadTrip(id) {
  const base = 'data/trips/' + id + '/';
  const res = await Promise.all([
    loadJSON(base + 'trip.json'),
    loadJSON(base + 'places.json').catch(function () { return { places: [] }; })
  ]);
  S.trip = res[0];
  S.places = res[1] || { places: [] };
  S.state = loadState(id);
  S.my = loadMy(id);
  S.wx = null; S.sea = null;
  S.q = ''; S.qcat = ''; S.qres = []; S.qerr = ''; S.qdone = false; S.qbusy = false; S.exportShow = false;
  localStorage.setItem('lastTrip', id);
  refreshWx();
  Sync.pull(id, S.state).then(function (remote) {
    if (!S.trip || S.trip.id !== id) return;          // 그새 다른 여행으로 옮겼으면 무시
    if (remote && remote.updatedAt > (S.state.updatedAt || 0)) {
      S.state = Object.assign(S.state, remote);
      render(); toast('다른 기기의 체크 상태를 받았습니다');
    }
  }).catch(function () {});
}
/* 이 기기에 저장된 목록(추가·삭제·이름 고치기)이 있으면, 분류만 기본 목록(dive-default.json) 값으로 다시 맞춥니다.
   체크는 항목 이름 기준이라 그대로 살아남고, 피클이 카테고리를 고쳐도 폰에 옛 분류가 남지 않습니다. */
function itemsList() {
  const def = (S.items && S.items.items) || [];
  const mine = S.state.items;
  if (!mine || !mine.length) return def;
  const catOf = {};
  def.forEach(function (c) { catOf[c[1]] = c[0]; });
  const legacy = {
    /* 옛 두 주제 묶음 */ '서류·인증': '서류', '수트·보온': '다이빙 장비', '안전·액세서리': '다이빙 장비', '건강·세면': '건강', '생활·전자': '생활', '의류·일상': '의류',
    /* 옛 13개 분류 (내가 추가한 항목이 옛 이름을 달고 있을 때) */ '다이빙 인증': '서류', '수트': '다이빙 장비', '보온': '다이빙 장비', '안전': '다이빙 장비', '액세서리': '다이빙 장비', '상비약': '건강', '생활용품': '생활',
    /* 옛 44개 목록 시절 분류 */ '장비': '다이빙 장비', '전자': '전자기기', '일상': '의류', '건강·상비약': '건강', '세면·선케어': '세면'
  };
  return mine.map(function (c) { return [catOf[c[1]] || legacy[c[0]] || c[0], c[1]]; });
}
function pendingList() { return itemsList().filter(function (c) { return !S.state.checks[c[1]]; }).map(function (c) { return c[1]; }); }

/* data/places.json 장소 + 내가 담은 장소 */
function allPlaces() {
  const base = (S.places && S.places.places) || [];
  return base.concat(S.my || []);
}
function groupOf(cat) {
  for (let i = 0; i < GROUPS.length; i++) if (GROUPS[i].cats.indexOf(cat) >= 0) return GROUPS[i];
  return { key: cat || '기타', label: cat || '기타', cats: [cat] };
}
function placeGroups() {
  const all = allPlaces();
  const used = {}, out = [];
  GROUPS.forEach(function (g) {
    const n = all.filter(function (p) { return g.cats.indexOf(p.category) >= 0; }).length;
    if (!n) return;
    g.cats.forEach(function (c) { used[c] = 1; });
    out.push({ key: g.key, label: g.label, cats: g.cats, count: n });
  });
  all.forEach(function (p) {
    const c = p.category || '기타';
    if (used[c]) return;
    used[c] = 1;
    out.push({ key: c, label: c, cats: [c], count: all.filter(function (x) { return (x.category || '기타') === c; }).length });
  });
  return out;
}
function pickedPlaces() { return allPlaces().filter(function (p) { return S.state.picks[p.id]; }); }

/* 중심: 내가 바꾼 중심 → places.json home → trip.json resort → 타클로반 시내 */
function myCenter() {
  if (!S.trip) return null;
  try {
    const c = JSON.parse(localStorage.getItem('center.' + S.trip.id) || 'null');
    return (c && c.ll) ? c : null;
  } catch (e) { return null; }
}
function setMyCenter(c) {
  if (!S.trip) return;
  if (c) localStorage.setItem('center.' + S.trip.id, JSON.stringify(c));
  else localStorage.removeItem('center.' + S.trip.id);
}
function center() {
  const c = myCenter();
  if (c) return c;
  const hm = S.places && S.places.home;
  if (hm && hm.ll) return { name: hm.name || '숙소', ll: hm.ll };
  const r = S.trip && S.trip.resort;
  if (r && r.ll) return { name: r.name || '숙소', ll: r.ll };
  return { name: '타클로반 시내', ll: [11.2440, 125.0030] };
}

/* ── 날씨·바다 (Open-Meteo 직접) ───────────────────────── */
function cached(key, ttl) {
  try {
    const c = JSON.parse(localStorage.getItem(key) || 'null');
    if (c && Date.now() - c.t < ttl) return c.v;
  } catch (e) {}
  return null;
}
async function refreshWx() {
  const ll = S.trip && S.trip.resort && S.trip.resort.ll;
  if (!ll) return;
  const wid = S.trip.id;
  try {
    let wx = cached('wx:' + ll.join(','), 3 * 3600 * 1000);
    if (!wx) {
      const u = 'https://api.open-meteo.com/v1/forecast?latitude=' + ll[0] + '&longitude=' + ll[1] +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
        '&timezone=auto&forecast_days=11';
      wx = await (await fetch(u)).json();
      localStorage.setItem('wx:' + ll.join(','), JSON.stringify({ t: Date.now(), v: wx }));
    }
    if (S.trip && S.trip.id === wid) S.wx = wx;
  } catch (e) {}
  try {
    let sea = cached('sea:' + ll.join(','), 3 * 3600 * 1000);
    if (!sea) {
      const u = 'https://marine-api.open-meteo.com/v1/marine?latitude=' + ll[0] + '&longitude=' + ll[1] +
        '&daily=wave_height_max,wave_period_max&hourly=sea_surface_temperature&timezone=auto&forecast_days=16';
      sea = await (await fetch(u)).json();
      localStorage.setItem('sea:' + ll.join(','), JSON.stringify({ t: Date.now(), v: sea }));
    }
    if (S.trip && S.trip.id === wid) S.sea = sea;
  } catch (e) {}
  if (S.trip && S.trip.id === wid) render();
}
function wxOf(dateStr) {
  if (!S.wx || !S.wx.daily) return null;
  const i = S.wx.daily.time.indexOf(dateStr);
  if (i < 0) return null;
  return {
    code: S.wx.daily.weather_code[i],
    hi: Math.round(S.wx.daily.temperature_2m_max[i]),
    lo: Math.round(S.wx.daily.temperature_2m_min[i]),
    rain: S.wx.daily.precipitation_probability_max[i]
  };
}
function seaOf(dateStr) {
  if (!S.sea || !S.sea.daily) return null;
  const i = S.sea.daily.time.indexOf(dateStr);
  if (i < 0) return null;
  let sst = null;
  const ht = (S.sea.hourly && S.sea.hourly.time) || [];
  const hs = (S.sea.hourly && S.sea.hourly.sea_surface_temperature) || [];
  const vals = [];
  for (let k = 0; k < ht.length; k++) {
    if (String(ht[k]).slice(0, 10) === dateStr && hs[k] != null) vals.push(hs[k]);
  }
  if (vals.length) sst = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
  return { wave: S.sea.daily.wave_height_max[i], period: S.sea.daily.wave_period_max[i], sst: sst };
}

/* ── 화면 ─────────────────────────────────────────────── */
/* 화면을 다시 그려도 스크롤 위치는 그대로 둡니다. 맨 위로 올릴 때만 renderTop().
   체크·찜은 아예 부분만 고쳐서(아래 paintBag·paintPick) 다시 그리지도 않습니다. */
let wantTop = false;
function renderTop() { wantTop = true; render(); }
function render() {
  const keepY = (wantTop || !window.scrollTo) ? 0 : (window.scrollY || window.pageYOffset || 0);
  if (!S.trip) {
    $('main').innerHTML = '<div class="empty">여행 데이터를 불러오지 못했습니다.<br>' + esc(S.err) + '</div>';
    $('h1').textContent = '불러오지 못했습니다';
    return;
  }
  const t = S.trip;
  document.title = t.name;
  $('h1').textContent = t.name;
  $('sub').textContent = [t.region, t.start ? mmdd(t.start) + ' ~ ' + mmdd(t.end) + ' (' + weekday(t.start) + '~' + weekday(t.end) + ')' : '', t.resort && t.resort.name].filter(Boolean).join(' · ');
  const dd = dday(t.start);
  $('dday').innerHTML = dd == null ? '' : '<small>DEPARTURE</small>' + (dd > 0 ? 'D-' + dd : dd === 0 ? 'D-DAY' : '여행 중 · 완료');

  paintStats();

  $('trips').innerHTML = (S.idx.trips || []).map(function (x) {
    return '<button data-act="trip" data-id="' + esc(x.id) + '" class="' + (x.id === t.id ? 'on' : '') + '">' + esc(x.name) + '</button>';
  }).join('');

  renderTabs();

  const p = $('main');
  if (S.tab === 'plan') p.innerHTML = panelPlan();
  else if (S.tab === 'places') p.innerHTML = panelPlaces();
  else if (S.tab === 'find') p.innerHTML = panelFind();
  else if (S.tab === 'chosen') p.innerHTML = panelChosen();
  else if (S.tab === 'bag') p.innerHTML = panelBag();
  else if (S.tab === 'fly') p.innerHTML = panelFly();
  else if (S.tab === 'sos') p.innerHTML = panelSos();

  if (wantTop) { wantTop = false; window.scrollTo(0, 0); }
  else if (keepY > 0) {
    window.scrollTo(0, keepY);
    requestAnimationFrame(function () {
      if (Math.abs((window.scrollY || 0) - keepY) > 1) window.scrollTo(0, keepY);
    });
  }
}
function paintStats() {
  const items = itemsList();
  const done = items.filter(function (c) { return S.state.checks[c[1]]; }).length;
  const st = $('stats');
  if (st) st.innerHTML = '<span><b>' + done + '<small style="font-size:11px;color:var(--mute)">/' + items.length + '</small></b>준비물</span>' +
    '<span><b>' + allPlaces().length + '</b>장소</span>' +
    '<span><b>' + pickedPlaces().length + '</b>찜</span>';
}
function renderTabs() {
  $('tabs').innerHTML = TABS.map(function (tab) {
    const n = tabN(tab[0]);
    return '<button data-act="tab" data-tab="' + tab[0] + '" class="' + (S.tab === tab[0] ? 'on' : '') + '">' +
      tab[1] + (n ? '<span class="n">' + n + '</span>' : '') + '</button>';
  }).join('');
}
function tabN(tab) {
  if (tab === 'places') return allPlaces().length;
  if (tab === 'chosen') return pickedPlaces().length;
  return 0;
}

/* 일정 */
function panelPlan() {
  const t = S.trip, out = [];
  if ((t.days || []).length && !t.days.some(function (d) { return wxOf(d.date); })) {
    out.push('<p class="hint">🌊 날짜별 날씨·바다 예보는 출발 2주 전부터 여기에 붙습니다.</p>');
  }
  const last = lastDiveMin();
  if (last != null) out.push('<div class="warn"><b>마지막 다이빙 마감</b><br>' + fmtMin(last) + ' (한국 시각) 전에 끝내야 합니다 — 비행 24시간 규칙</div>');
  (t.days || []).forEach(function (d, i) {
    out.push('<div class="card"><div class="daytag">DAY ' + ('0' + (i + 1)).slice(-2) + '</div>' +
      '<div class="dh"><b>' + esc(mmdd(d.date)) + ' (' + weekday(d.date) + ')</b><span>' + esc(d.title || '') + '</span></div>' +
      wxStrip(d.date) + seaStrip(d.date));
    (d.items || []).forEach(function (it) {
      const ty = it.type || '관광';
      out.push('<div class="it"><div class="dot" style="background:' + (COLOR[ty] || '#828282') + '"></div><div style="flex:1">' +
        '<div class="tt"><span class="tm">' + esc(it.time || '') + '</span>' + esc(it.title || '') +
        '<span class="ty">' + esc(ty) + '</span></div>' +
        (it.place ? '<div class="nt"><a href="' + mapsFor(it.place) + '" target="_blank" rel="noopener">' + esc(it.place) + ' ↗</a></div>' : '') +
        (it.note ? '<div class="nt">' + esc(it.note) + '</div>' : '') + '</div></div>');
    });
    out.push('</div>');
  });
  if (!(t.days || []).length) out.push('<div class="empty">일정이 아직 없습니다.<br>상훈이에게 "일정 짜줘"라고 하시면 여기에 들어옵니다.</div>');
  if ((t.tips || []).length) {
    out.push('<div class="card"><h2>팁</h2><div class="rows">' +
      t.tips.map(function (x) { return '<div style="display:block">· ' + esc(x) + '</div>'; }).join('') + '</div></div>');
  }
  return out.join('');
}

function wxStrip(date) {
  const w = wxOf(date);
  if (!w) return '';
  return '<div class="sea"><span>' + (WCODE[w.code] || '') + ' ' + w.hi + '°/' + w.lo + '°</span>' +
    (w.rain != null ? '<span>비 ' + w.rain + '%</span>' : '') + '</div>';
}
function seaStrip(date) {
  const s = seaOf(date);
  if (!s || s.wave == null) return '';
  const lv = s.wave < 1 ? ['좋음', 'g'] : s.wave < 1.5 ? ['보통', 'm'] : ['거침', 'b'];
  const suit = s.sst == null ? '' : s.sst >= 28.5 ? '래시가드·3mm' : s.sst >= 26.5 ? '3mm' : s.sst >= 24 ? '5mm' : '5mm+후드';
  return '<div class="sea"><span class="' + lv[1] + '">파도 ' + Number(s.wave).toFixed(1) + 'm · ' + lv[0] + '</span>' +
    (s.sst != null ? '<span>수온 <b>' + s.sst.toFixed(1) + '°</b></span>' : '') +
    (suit ? '<span>' + suit + '</span>' : '') + '</div>';
}

/* 장소 — 전체 + 카테고리 칩 */
function catChips() {
  const all = allPlaces();
  const groups = placeGroups();
  const chips = [['all', '전체', all.length]].concat(groups.map(function (g) { return [g.key, g.label, g.count]; }));
  return '<div class="chiprow">' + chips.map(function (c) {
    const on = (S.gcat || 'all') === c[0] || (!groups.some(function (g) { return g.key === S.gcat; }) && c[0] === 'all');
    return '<button class="chip' + (on ? ' on' : '') + '" data-act="gcat" data-key="' + esc(c[0]) + '">' +
      esc(c[1]) + '<i>' + c[2] + '</i></button>';
  }).join('') + '</div>';
}
function panelPlaces() {
  const all = allPlaces();
  const groups = placeGroups();
  let h = catChips();
  if (!all.length) return h + '<div class="empty">아직 장소가 없습니다.<br><b>찾기</b>에서 주변을 검색해 담아 보세요.</div>';
  h += '<p class="hint">마음에 드는 곳은 <b>☆ 찜</b>. 거리는 숙소 기준, 예약은 카드의 버튼으로.</p>';

  const gk = (S.gcat && groups.some(function (g) { return g.key === S.gcat; })) ? S.gcat : 'all';
  if (gk === 'all') {
    groups.forEach(function (g) {
      h += '<div class="grp">' + esc(g.label) + '<i>' + g.count + '</i></div>';
      all.filter(function (p) { return g.cats.indexOf(p.category) >= 0; }).forEach(function (p) { h += card(p); });
    });
  } else {
    const g = groups.filter(function (x) { return x.key === gk; })[0];
    all.filter(function (p) { return g.cats.indexOf(p.category) >= 0; }).forEach(function (p) { h += card(p); });
  }
  return h;
}

function card(x) {
  const on = !!S.state.picks[x.id];
  const mine = x.addedBy === 'me';
  const meta = [];
  if (x.rating) meta.push('★ ' + x.rating + (x.reviews ? ' (' + x.reviews + ')' : ''));
  if (x.area) meta.push(x.area);
  if (x.price) meta.push(x.price);
  const d = x.dist;
  let h = '<div class="pk' + (on ? ' chosen' : '') + '"' + (mine ? ' data-mine="' + esc(x.id) + '"' : '') + '>' +
    '<div class="top"><div class="nm"><b>' + esc(x.name) + '</b>' + (mine ? '<span class="mine">내가 담음</span>' : '') +
    (meta.length ? '<div class="area">' + esc(meta.join(' · ')) + '</div>' : '') +
    (d ? '<div class="area"><span class="dist">숙소에서 ' + (d.mode === 'walk' ? '도보 ' : '차 ') + d.min + '분 · ' + d.km + 'km</span></div>' : '') +
    '</div><div class="acts"><button class="star' + (on ? ' on' : '') + '" data-act="pick" data-id="' + esc(x.id) + '">' + (on ? '★ 찜함' : '☆ 찜') + '</button>' +
    (mine ? '<button class="x" data-act="delmine" data-id="' + esc(x.id) + '" aria-label="삭제">✕</button>' : '') +
    '</div></div>';
  if (x.why) h += '<div class="why">' + esc(x.why) + '</div>';
  const rows = [['영업', x.hours], ['주소', x.address], ['전화', x.phone], ['예약', x.reserve]];
  h += '<div class="rows">' + rows.filter(function (r) { return r[1]; }).map(function (r) {
    return '<div><span>' + r[0] + '</span><span>' + esc(r[1]) + '</span></div>';
  }).join('') + '</div><div class="btns">';
  if (x.phone) h += '<a class="res" href="tel:' + esc(String(x.phone).replace(/[^\d+]/g, '')) + '">전화</a>';
  if (x.maps) h += '<a href="' + esc(x.maps) + '" target="_blank" rel="noopener">지도</a>';
  if (x.appLink) h += '<a href="' + esc(x.appLink) + '" target="_blank" rel="noopener">' + esc(x.app || '예약') + '</a>';
  h += '</div></div>';
  return h;
}
function mapsFor(name) {
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(name + ' ' + (S.trip.region || ''));
}

function panelChosen() {
  const list = pickedPlaces();
  if (!list.length) return '<div class="empty">아직 찜한 곳이 없습니다.<br>장소 탭에서 ☆ 찜을 눌러 보세요.</div>';
  const out = [];
  const groups = placeGroups();
  groups.forEach(function (g) {
    const picked = list.filter(function (p) { return g.cats.indexOf(p.category) >= 0; });
    if (!picked.length) return;
    out.push('<div class="grp">' + esc(g.label) + '</div>');
    picked.forEach(function (x) { out.push(card(x)); });
  });
  return out.join('');
}

/* ── 찾기 ─────────────────────────────────────────────── */
function panelFind() {
  const c = center();
  const mine = myCenter();
  let h = '<div class="card">' +
    '<div class="findbar"><input id="q" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="가게·지역 이름 (예: Maribago Grill, 마사지)" value="' + esc(S.q) + '">' +
    '<button data-act="find">찾기</button></div>' +
    '<div class="chiprow">' + SCATS.map(function (s) {
      return '<button class="chip' + (S.qcat === s[0] ? ' on' : '') + '" data-act="qcat" data-key="' + esc(s[0]) + '">' + esc(s[1]) + '</button>';
    }).join('') + '</div>' +
    '<div class="hint" style="margin-top:10px">중심 <b>' + esc(c.name) + '</b> 기준 · ' +
    '<span class="lnk" data-act="setcenter">중심 바꾸기</span>' +
    (mine ? ' · <span class="lnk" data-act="resetcenter">숙소로</span>' : '') + '</div>' +
    '<p class="hint">OpenStreetMap에서 찾습니다. 이름을 넣거나 카테고리만 눌러도 주변 목록이 나옵니다. 결과가 실제와 다를 수 있으니 전화·지도로 한 번 더 확인하세요.</p>' +
    '</div>' +
    '<div id="sres">' + resultsHTML() + '</div>' + mineBox();
  return h;
}
function resultsHTML() {
  if (S.qbusy) return '<div class="card"><div class="empty">찾는 중…</div></div>';
  if (S.qerr) return '<div class="warn">' + esc(S.qerr) +
    '<div style="margin-top:9px"><button class="tool" data-act="retry">다시 찾기</button></div></div>';
  if (!S.qdone) return '<div class="card"><div class="empty">이름으로 찾거나 카테고리를 눌러 보세요.<br>마음에 드는 곳은 <b>＋ 담기</b>로 장소에 넣습니다.</div></div>';
  if (!S.qres.length) return '<div class="card"><div class="empty">주변에서 찾지 못했습니다.<br>다른 이름으로 찾아보세요.</div>' +
    '<div class="btns" style="padding:0 16px 16px"><button class="tool" data-act="setcenter">중심 바꾸기</button></div></div>';
  let h = '<div class="reshead">결과 ' + S.qres.length + '곳 · 가까운 순</div>';
  S.qres.forEach(function (r, i) { h += resCard(r, i); });
  return h;
}
function resCard(r, i) {
  const added = isAdded(r);
  const d = r.dist;
  let h = '<div class="pk"><div class="top"><div class="nm"><b>' + esc(r.name) + '</b>' +
    '<div class="area">' + esc(r.cat || '기타') + (r.kind ? ' · ' + esc(r.kind) : '') + '</div>' +
    (d ? '<div class="area"><span class="dist">' + (d.mode === 'walk' ? '도보 ' : '차 ') + d.min + '분 · ' + d.km + 'km</span></div>' : '') +
    '</div><div class="acts"><button class="addbtn' + (added ? ' done' : '') + '" data-act="addplace" data-i="' + i + '"' + (added ? ' disabled' : '') + '>' +
    (added ? '담김' : '＋ 담기') + '</button></div></div>';
  const rows = [['주소', r.address], ['전화', r.phone], ['영업', r.hours]];
  const has = rows.some(function (x) { return x[1]; });
  if (has) h += '<div class="rows">' + rows.filter(function (x) { return x[1]; }).map(function (x) {
    return '<div><span>' + x[0] + '</span><span>' + esc(x[1]) + '</span></div>';
  }).join('') + '</div>';
  h += '<div class="btns"><a href="https://www.google.com/maps/search/?api=1&query=' + r.lat + ',' + r.lon +
    '" target="_blank" rel="noopener">지도</a>' +
    (r.phone ? '<a class="res" href="tel:' + esc(String(r.phone).replace(/[^\d+]/g, '')) + '">전화</a>' : '') +
    (r.website ? '<a href="' + esc(r.website) + '" target="_blank" rel="noopener">홈페이지</a>' : '') +
    '</div></div>';
  return h;
}
function normName(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
function isAdded(r) {
  return allPlaces().some(function (p) {
    if (r.osm && p.osm) return p.osm === r.osm;
    return normName(p.name) === normName(r.name);
  });
}
function mineBoxInner() {
  let h = '<div class="mh"><b>내가 담은 곳 ' + S.my.length + '</b>' +
    '<button class="tool" data-act="export">JSON 복사</button></div>' +
    '<p class="hint">복사한 내용을 상훈이에게 붙여 주면 정식 장소로 넣어 둡니다. 길게 누르면 뺄 수 있습니다.</p>';
  if (S.exportShow) h += '<textarea class="exp" rows="6" readonly>' + esc(JSON.stringify(S.my, null, 1)) + '</textarea>';
  h += S.my.map(function (p) {
    return '<div class="minerow" data-mine="' + esc(p.id) + '"><span>' + esc(p.name) + '</span><i>' + esc(p.category) + '</i>' +
      '<button class="x" data-act="delmine" data-id="' + esc(p.id) + '">✕</button></div>';
  }).join('');
  return h;
}
function mineBox() {
  if (!S.my.length) return '';
  return '<div class="card" id="minebox">' + mineBoxInner() + '</div>';
}
function paintResults() {
  const el = $('sres');
  if (el) el.innerHTML = resultsHTML();
}
function refreshMineBox() {
  const box = $('minebox');
  if (!S.my.length) { if (box) box.parentNode.removeChild(box); return; }
  if (box) box.innerHTML = mineBoxInner();
  else if ($('sres')) $('sres').insertAdjacentHTML('afterend', '<div class="card" id="minebox">' + mineBoxInner() + '</div>');
}

async function runSearch(text, cat) {
  if (text != null) S.q = text;
  if (cat != null) S.qcat = cat;
  if (!String(S.q).trim() && !S.qcat) { S.qdone = false; S.qerr = ''; S.qres = []; paintResults(); return; }
  if (!window.PlaceSearch) { S.qerr = '검색 모듈을 불러오지 못했습니다. 앱을 새로고침해 주세요.'; S.qdone = true; paintResults(); return; }
  S.qbusy = true; S.qerr = ''; paintResults();
  try {
    const res = await window.PlaceSearch.search({ center: center().ll, text: String(S.q).trim(), cat: S.qcat });
    S.qres = (res && res.items) || [];
    S.qdone = true;
  } catch (e) {
    S.qres = []; S.qdone = true;
    S.qerr = (e && e.kind === 'busy')
      ? '지금 주변 검색(OpenStreetMap)이 붐빕니다. 1~2분 뒤 다시 눌러 주세요. 이름으로 찾기는 지금도 됩니다.'
      : '검색하지 못했습니다. 인터넷 연결을 확인해 주세요.';
  }
  S.qbusy = false;
  paintResults();
}

function placeFromResult(r) {
  const d = r.dist || { km: 0, min: 0, mode: 'drive' };
  return {
    id: 'me-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    name: r.name,
    category: r.cat || '기타',
    area: '',
    rating: '', reviews: '',
    hours: r.hours || '',
    price: '',
    dist: { min: d.min, km: d.km, mode: d.mode },
    maps: 'https://www.google.com/maps/search/?api=1&query=' + r.lat + ',' + r.lon,
    address: r.address || '',
    why: 'OpenStreetMap에서 찾아 담음' + (r.kind ? ' · ' + r.kind : ''),
    phone: r.phone || '',
    whatsapp: '', app: '', appLink: '',
    tags: [],
    source: '직접 검색 (OSM) ' + todayStr(),
    addedBy: 'me',
    addedAt: todayStr(),
    ll: [r.lat, r.lon],
    osm: r.osm || ''
  };
}
function addPlace(i) {
  const r = S.qres[i];
  if (!r) return;
  if (isAdded(r)) { toast('이미 담긴 곳입니다'); return; }
  S.my.push(placeFromResult(r));
  saveMy();
  toast('담았습니다 · 장소 탭에서 볼 수 있습니다');
  paintResults();
  refreshMineBox();
  renderTabs();
}
function delMine(id, skip) {
  const p = S.my.filter(function (x) { return x.id === id; })[0];
  if (!p) return;
  if (!skip && !confirm('"' + p.name + '" 를 담은 목록에서 뺄까요?')) return;
  S.my = S.my.filter(function (x) { return x.id !== id; });
  saveMy();
  delete S.state.picks[id];
  saveState();
  render(); toast('뺐습니다');
}
function copyText(txt) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(txt).then(function () { return true; }, function () { return legacyCopy(txt); });
  }
  return Promise.resolve(legacyCopy(txt));
}
function legacyCopy(txt) {
  try {
    const ta = document.createElement('textarea');
    ta.value = txt; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.left = '-9999px';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) { return false; }
}
function exportMine() {
  if (!S.my.length) { toast('담은 곳이 없습니다'); return; }
  copyText(JSON.stringify(S.my, null, 1)).then(function (ok) {
    if (ok) { if (S.exportShow) { S.exportShow = false; render(); } toast('복사했습니다 · 채팅에 붙여 주세요'); }
    else { S.exportShow = true; render(); toast('복사가 막혔습니다. 아래 글을 길게 눌러 복사하세요'); }
  });
}
function changeCenter() {
  const c = center();
  const name = prompt('검색 중심을 어디로 할까요?\n(예: 타클로반 시내, SM City Cebu, Maribago)', myCenter() ? c.name : '');
  if (name === null) return;
  const q = String(name).trim();
  if (!q) return;
  if (!window.PlaceSearch) { toast('검색 모듈을 불러오지 못했습니다'); return; }
  toast('중심을 찾는 중…');
  window.PlaceSearch.geocode(q, c.ll).then(function (hit) {
    if (!hit) { toast('"' + q + '" 를 찾지 못했습니다'); return; }
    setMyCenter({ name: hit.name, ll: hit.ll });
    S.qres = []; S.qdone = false;
    render();
    toast('중심: ' + hit.name);
  }).catch(function () { toast('중심을 찾지 못했습니다. 잠시 뒤 다시'); });
}

/* 준비물 */
/* 카테고리 접힘 상태는 이 기기에만 저장합니다(bagfold.<여행id>). 목록 순서·체크와 무관. */
function bagFoldMap() {
  if (!S.trip) return {};
  try {
    const m = JSON.parse(localStorage.getItem('bagfold.' + S.trip.id) || '{}');
    return (m && typeof m === 'object') ? m : {};
  } catch (e) { return {}; }
}
function saveBagFold(m) {
  if (!S.trip) return;
  try { localStorage.setItem('bagfold.' + S.trip.id, JSON.stringify(m || {})); } catch (e) {}
}
function panelBag() {
  const items = itemsList();
  const done = items.filter(function (c) { return S.state.checks[c[1]]; }).length;
  const pct = items.length ? Math.round(done * 100 / items.length) : 0;
  const cats = [];
  items.forEach(function (c) { if (cats.indexOf(c[0]) < 0) cats.push(c[0]); });
  const order = (S.items && S.items.categories) || ['서류', '다이빙 장비', '수중 촬영', '건강', '세면', '전자기기', '생활', '의류'];  // 기본 값: data/items/dive-default.json 을 못 읽었을 때만
  cats.sort(function (a, b) { const ia = order.indexOf(a); const ib = order.indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); });
  const fold = bagFoldMap();
  const allFolded = cats.length > 0 && cats.every(function (c) { return !!fold[c]; });
  let h = '<div class="card"><div class="prog"><div class="bar"><i id="pbar" style="width:' + pct + '%"></i></div><b id="pcnt">' + done + ' / ' + items.length + '</b></div>' +
    '<p class="hint" style="margin:10px 0 0">항목을 누르면 챙김 표시 · ✏️로 이름 고치기. 카테고리 이름을 누르면 접힙니다.</p>' +
    (cats.length ? '<div class="bagtools"><button class="tool" data-act="foldall">' + (allFolded ? '모두 펴기' : '모두 접기') + '</button></div>' : '') +
    '<div class="add"><select id="acat">' + order.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select>' +
    '<input id="aname" placeholder="추가할 준비물" maxlength="60"><button data-act="additem">추가</button></div></div>';
  if (!items.length) h += '<div class="empty">준비물 목록이 비었습니다.</div>';
  cats.forEach(function (cat) {
    const rows = items.filter(function (c) { return c[0] === cat; });
    const cdone = rows.filter(function (c) { return S.state.checks[c[1]]; }).length;
    const folded = !!fold[cat];
    h += '<div class="catsec' + (folded ? ' folded' : '') + '" data-cat="' + esc(cat) + '">' +
      '<button class="cathead" data-act="fold" data-cat="' + esc(cat) + '" aria-expanded="' + (folded ? 'false' : 'true') + '">' +
      '<span class="cname">' + esc(cat) + '</span>' +
      '<span class="ccnt' + (cdone === rows.length ? ' full' : '') + '"><b>' + cdone + '</b>/' + rows.length + '</span>' +
      '<span class="chev">▾</span></button>';
    rows.forEach(function (c) {
      const on = !!S.state.checks[c[1]];
      h += '<div class="ck' + (on ? ' done' : '') + '"><div class="box" data-act="check" data-name="' + esc(c[1]) + '">' + (on ? '✓' : '') + '</div>' +
        '<div class="lb" data-act="check" data-name="' + esc(c[1]) + '">' + esc(c[1]) + '</div>' +
        '<button class="pen" data-act="edititem" data-name="' + esc(c[1]) + '" aria-label="이름 고치기" title="이름 고치기">✏️</button>' +
        '<button class="x" data-act="delitem" data-name="' + esc(c[1]) + '" aria-label="삭제">✕</button></div>';
    });
    h += '</div>';
  });
  return h;
}

/* 접기/펴기는 DOM 클래스만 바꿉니다. 다시 그리지 않으므로 스크롤이 그대로입니다. */
function paintFold() {
  const m = bagFoldMap();
  const cats = [];
  document.querySelectorAll('#main .catsec').forEach(function (sec) {
    const cat = sec.getAttribute('data-cat');
    cats.push(cat);
    const f = !!m[cat];
    sec.classList.toggle('folded', f);
    const head = sec.querySelector('.cathead');
    if (head) head.setAttribute('aria-expanded', f ? 'false' : 'true');
  });
  const btn = document.querySelector('#main [data-act="foldall"]');
  if (btn) btn.textContent = (cats.length && cats.every(function (c) { return !!m[c]; })) ? '모두 펴기' : '모두 접기';
}
function toggleFold(cat) {
  if (!cat) return;
  const m = bagFoldMap();
  if (m[cat]) delete m[cat]; else m[cat] = 1;
  saveBagFold(m);
  paintFold();
}
function foldAll() {
  const cats = [];
  document.querySelectorAll('#main .catsec').forEach(function (s) { cats.push(s.getAttribute('data-cat')); });
  if (!cats.length) return;
  const m = bagFoldMap();
  const allFolded = cats.every(function (c) { return !!m[c]; });
  const next = {};
  if (!allFolded) cats.forEach(function (c) { next[c] = 1; });
  saveBagFold(next);
  paintFold();
}

/* 준비물 이름 고치기 — 그 줄만 입력창으로 바꿉니다. 체크 상태도 새 이름으로 옮겨 둡니다. */
function startEdit(name, btn) {
  const row = btn && btn.closest ? btn.closest('.ck') : null;
  if (!row) return;
  if (row.classList.contains('editing')) {
    const cur = row.querySelector('input.ed');
    if (cur) cur.focus();
    return;
  }
  const lb = row.querySelector('.lb');
  if (!lb) return;
  const inp = document.createElement('input');
  inp.className = 'ed';
  inp.type = 'text';
  inp.value = name;
  inp.maxLength = 80;
  inp.setAttribute('enterkeyhint', 'done');
  inp.setAttribute('autocapitalize', 'off');
  inp.setAttribute('autocomplete', 'off');
  inp.setAttribute('aria-label', '준비물 이름');
  row.classList.add('editing');
  lb.style.display = 'none';
  lb.parentNode.insertBefore(inp, lb);
  let closed = false;
  function finish(save) {
    if (closed) return;
    closed = true;
    const v = inp.value;
    if (inp.parentNode) inp.parentNode.removeChild(inp);
    lb.style.display = '';
    row.classList.remove('editing');
    if (save) commitRename(name, v, row);
  }
  inp.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  inp.addEventListener('blur', function () { finish(true); });
  inp.focus();
  try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {}
}
function commitRename(oldName, raw, row) {
  const n = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
  if (!n || n === oldName) return;
  if (n.length > 80) return;
  const list = itemsList().map(function (x) { return [x[0], x[1]]; });
  if (list.some(function (x) { return x[1] === n; })) { toast('이미 있는 항목입니다'); return; }
  let hit = false;
  list.forEach(function (x) { if (x[1] === oldName) { x[1] = n; hit = true; } });
  if (!hit) return;
  S.state.items = list;
  if (S.state.checks[oldName]) { delete S.state.checks[oldName]; S.state.checks[n] = true; }
  saveState();
  if (row) {
    row.querySelectorAll('[data-name]').forEach(function (el) { el.setAttribute('data-name', n); });
    const lb = row.querySelector('.lb'); if (lb) lb.textContent = n;
    const box = row.querySelector('.box'); if (box) box.textContent = S.state.checks[n] ? '✓' : '';
    row.classList.toggle('done', !!S.state.checks[n]);
  }
  toast('이름을 고쳤습니다');
}

/* 체크 토글은 이 줄과 진행바·상단 숫자만 고칩니다. 화면을 다시 그리지 않으니 스크롤·포커스가 안 튭니다. */
function paintBag() {
  const items = itemsList();
  const done = items.filter(function (c) { return S.state.checks[c[1]]; }).length;
  const bar = $('pbar'), cnt = $('pcnt');
  if (bar) bar.style.width = (items.length ? Math.round(done * 100 / items.length) : 0) + '%';
  if (cnt) cnt.textContent = done + ' / ' + items.length;
  document.querySelectorAll('#main .ck').forEach(function (row) {
    const box = row.querySelector('.box[data-act="check"]');
    if (!box) return;
    const on = !!S.state.checks[box.dataset.name];
    const was = row.classList.contains('done');
    if (was !== on) row.classList.toggle('done', on);
    const mark = on ? '✓' : '';
    if (box.textContent !== mark) box.textContent = mark;
  });
  // 카테고리 머리의 3/19 배지도 함께 고칩니다.
  document.querySelectorAll('#main .catsec').forEach(function (sec) {
    const rows = sec.querySelectorAll('.ck');
    let d = 0;
    rows.forEach(function (r) { if (r.classList.contains('done')) d++; });
    const cc = sec.querySelector('.ccnt');
    if (cc) {
      cc.innerHTML = '<b>' + d + '</b>/' + rows.length;
      cc.classList.toggle('full', rows.length > 0 && d === rows.length);
    }
  });
  paintStats();
}

/* 항공·숙소 */
function legMin(which) {
  const f = S.trip.flights && S.trip.flights[which];
  if (!f) return null;
  const local = (S.state.flight || {})[which] || {};
  const dep = local.dep || f.dep;
  return dep ? kstMin(f.date, dep, f.from) : null;
}
function lastDiveMin() {
  const back = legMin('back');
  if (back == null) return null;
  // back 은 '한국 시각' 기준 분. 세부 출발 시각은 현지라 이미 보정됨.
  return back - 24 * 60;
}
function panelFly() {
  const t = S.trip, out = [];
  const sec = function (which, label) {
    const f = t.flights && t.flights[which];
    if (!f) return '';
    const local = (S.state.flight || {})[which] || {};
    const dep = local.dep || f.dep;
    const arr = local.arr || f.arr;
    const pnr = local.pnr || f.pnr;
    let h = '<div class="daytag">' + label + '</div><div class="leg"><div class="lt"><b>' + esc(f.code || '편명 미정') + '</b><span>' + esc(f.airline || '') + '</span></div>' +
      '<div class="route">' + esc(f.from) + ' → ' + esc(f.to) + '</div>' +
      '<div class="lmeta"><span>' + esc(mmdd(f.date)) + ' (' + weekday(f.date) + ')</span>' +
      (dep ? '<span>' + esc(dep) + ' 출발</span>' : '<span style="color:var(--red)">출발 시각 미입력</span>') +
      (arr ? '<span>' + esc(arr) + ' 도착</span>' : '') +
      (pnr ? '<span>예약번호 <b>' + esc(pnr) + '</b></span>' : '') + '</div>';
    const d = kstMin(f.date, dep, f.from);
    if (d != null) {
      const oh = ciHours(f.code);
      h += '<div class="fnote">' +
        '<div>체크인 열림 · ' + fmtMin(d - oh * 60) + ' (한국 시각, 출발 ' + oh + '시간 전 — 항공사 확인 필요)</div>' +
        '<div>공항 도착 · ' + fmtMin(d - 180) + ' (한국 시각, 국제선 3시간 전)</div>' +
        (f.note ? '<div>' + esc(f.note) + '</div>' : '') + '</div>';
    } else {
      h += '<div class="fnote">출발 시각을 넣으면 체크인 열리는 시각과 공항 도착 시각을 계산합니다.</div>';
    }
    h += '</div>';
    return h;
  };
  out.push('<div class="card"><h2>항공편</h2>' + sec('out', 'OUTBOUND') + sec('back', 'RETURN') +
    '<div class="btns"><button data-act="editflight">시각·예약번호 입력</button></div></div>');
  const last = lastDiveMin();
  if (last != null) out.push('<div class="warn"><b>마지막 다이빙 마감</b><br>' + fmtMin(last) + ' (한국 시각) 전 — 비행까지 24시간을 비웁니다.</div>');
  if (t.resort && t.resort.name) {
    out.push('<div class="card"><h2>숙소</h2><div><b>' + esc(t.resort.name) + '</b>' +
      (t.resort.area ? '<div class="area">' + esc(t.resort.area) + '</div>' : '') +
      '<div class="rows"><div><span>체크인</span><span>' + esc(t.resort.checkin || '') + ' / 체크아웃 ' + esc(t.resort.checkout || '') + '</span></div></div>' +
      (t.resort.note ? '<div class="nt">' + esc(t.resort.note) + '</div>' : '') +
      (t.resort.maps ? '<div class="btns"><a href="' + esc(t.resort.maps) + '" target="_blank" rel="noopener">지도에서 보기</a></div>' : '') +
      '</div></div>');
  }
  return out.join('');
}

/* 비상 */
/* ── 응급 증상 빠른 신고 (DiveAssure) ─────────────────── */
/* 여행지 표기는 메일 본문에 그대로 들어갑니다. 새 여행이 생기면 여기에 한 줄 추가. */
function sosPlace() {
  const id = (S.trip && S.trip.id) || '';
  if (id.indexOf('cebu') === 0) return 'Cebu / Mactan (Seahorse Dive, Maribago)';
  if (id.indexOf('leyte') === 0) return 'Leyte / Padre Burgos';
  const t = S.trip || {};
  return [t.region, t.resort && t.resort.name].filter(Boolean).join(' / ') || '[Enter Location]';
}
/* 내 정보 기본값 — 비워 둡니다. 저장소는 공개라 개인정보를 코드에 두지 않고,
   폰에 저장한 값(sosinfo)이나 화면에서 직접 입력한 값만 씁니다. */
const DEFAULT_SOS_INFO = { holder: 'Hyunmin Kim', policy: '1844299', ccEmail: 'stevek3833@gmail.com' };
function sosInfo() {
  // 여행을 바꿔도 같은 사람 정보를 쓰도록 폰 전체에 한 벌만 저장합니다(sosinfo).
  let g = null;
  try { g = JSON.parse(localStorage.getItem('sosinfo') || 'null'); } catch (e) { g = null; }
  const v = (S.state && S.state.insurance) || {};
  // 폰에 저장된 값이 있으면 그 값이 우선이고, 비어 있는 칸만 기본값으로 채웁니다.
  const pick = function (k) {
    const own = String((g && g[k] != null) ? g[k] : (v[k] || '')).trim();
    return own || String((DEFAULT_SOS_INFO && DEFAULT_SOS_INFO[k]) || '').trim();
  };
  return { holder: pick('holder'), policy: pick('policy'), cc: pick('ccEmail') };
}
function saveSosInfo(k, val) {
  let g = null;
  try { g = JSON.parse(localStorage.getItem('sosinfo') || 'null'); } catch (e) { g = null; }
  g = (g && typeof g === 'object') ? g : {};
  g[k] = val;
  try { localStorage.setItem('sosinfo', JSON.stringify(g)); } catch (e) {}
  if (S.state) { S.state.insurance = S.state.insurance || {}; S.state.insurance[k] = val; saveState(); }
}
/* ── 내 정보 원클릭 저장 (#sos=…) ─────────────────────────
   링크 하나로 폰에만 내 정보를 넣습니다. 값은 주소의 '#' 뒤에만 있어 서버로 가지 않고,
   저장이 끝나면 주소창에서 바로 지웁니다. 저장소(공개)에는 값이 아니라 코드만 둡니다. */
const SOS_KEYS = ['holder', 'policy', 'ccEmail'];
function sosB64Decode(s) {
  let b = String(s || '').replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  while (b.length % 4) b += '=';
  const bin = atob(b);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8').decode(u8);
}
/* #sos=<코드> 를 읽어 {holder, policy, ccEmail} 로 돌려줍니다. 없거나 깨졌으면 null. */
function sosParseHash() {
  const h = String(location.hash || '').replace(/^#/, '');
  if (h.indexOf('sos') < 0) return null;
  let ps;
  try { ps = new URLSearchParams(h); } catch (e) { return null; }
  const raw = ps.get('sos');
  if (raw == null) return null;
  const s = String(raw).trim();
  let o = null;
  if (s.charAt(0) === '{') { try { o = JSON.parse(s); } catch (e) { o = null; } }
  if (!o) { try { o = JSON.parse(sosB64Decode(s)); } catch (e) { o = null; } }
  if (!o || typeof o !== 'object') {   // #sos=name=…&id=… 처럼 나눠 적은 형태도 받습니다
    o = {};
    try { new URLSearchParams(s).forEach(function (v, k) { o[k] = v; }); } catch (e) {}
    ps.forEach(function (v, k) { if (k !== 'sos') o[k] = v; });
  }
  const out = {};
  const put = function (a, b) { if (o[a] != null && String(o[a]).trim()) out[b] = String(o[a]).trim(); };
  put('name', 'holder'); put('holder', 'holder');
  put('id', 'policy'); put('policy', 'policy');
  put('cc', 'ccEmail'); put('ccEmail', 'ccEmail');
  return (out.holder || out.policy || out.ccEmail) ? out : null;
}
/* 주소창에서 #sos=… 를 바로 지웁니다(방문 기록에도 남기지 않음). */
function sosClearHash() {
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
}
/* 받은 값을 폰(sosinfo)에 저장하고 주소에서 값을 지웁니다. */
function sosStore(o) {
  let g = null;
  try { g = JSON.parse(localStorage.getItem('sosinfo') || 'null'); } catch (e) { g = null; }
  g = (g && typeof g === 'object') ? g : {};
  SOS_KEYS.forEach(function (k) { if (o[k] != null) g[k] = o[k]; });
  try { localStorage.setItem('sosinfo', JSON.stringify(g)); } catch (e) {}
  // 새 버전 설치로 화면이 한 번 새로 고침돼도 비상 탭이 다시 열리도록 이 탭에만 표시를 남깁니다.
  try { sessionStorage.setItem('sosJustIn', '1'); } catch (e) {}
  sosClearHash();
}
/* 지금 여행 상태에도 같은 값을 채워 비상 탭이 바로 새 값으로 그려지게 합니다. */
function sosApplyState(o) {
  if (!S.state) return;
  S.state.insurance = S.state.insurance || {};
  SOS_KEYS.forEach(function (k) { if (o[k] != null) S.state.insurance[k] = o[k]; });
  saveState();
}

function sosWho(i) {
  if (!i.holder && !i.policy) return '[Enter Name / ID]';
  return (i.holder || '[Name]') + ' / ' + (i.policy || '[ID]');
}
/* 오늘 날짜(YYYY-MM-DD) — 상해 신고 메일의 사고일 기본값 */
function sosDate() {
  const d = new Date();
  const z = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
}
function sosSubject(sx) { return sxIsInj(sx) ? SOS_SUBJECT_INJ : SOS_SUBJECT; }
function sosBody(sx) {
  if (sxIsInj(sx)) {
    // 일반 상해는 '문의'가 아니라 사고 접수·청구 통보로 읽히게 씁니다.
    const i = sosInfo();
    return [
      'DIVING INJURY REPORT - NON-EMERGENCY CLAIM NOTIFICATION',
      '',
      'Incident Type: Non-emergency Diving Injury (Claim Notification)',
      'Symptom / Injury Details: ' + sx.en,
      'Member Name: ' + (i.holder || '[Name]'),
      'DiveAssure Policy ID: ' + (i.policy || '[ID]'),
      'Trip / Location: ' + sosPlace(),
      'Incident Date: ' + sosDate(),
      '',
      'Request: Please log this diving-related injury while coverage is active. I am seeking local medical evaluation. If estimated expenses exceed USD 500 or require follow-up, please advise on pre-authorization.',
      ''
    ].join('\n');
  }
  return [
    'URGENT - DIVING MEDICAL EMERGENCY',
    '',
    'Symptom: ' + sx.en,
    'Member Name / DiveAssure ID: ' + sosWho(sosInfo()),
    'Trip / Location: ' + sosPlace(),
    '',
    'Request: Please advise the nearest approved hospital / hyperbaric chamber and issue immediate medical pre-authorization. Please reply-all (including CC) urgently.',
    ''
  ].join('\n');
}
function sosHref(sx) {
  const i = sosInfo();
  let u = 'mailto:' + SOS_TO + '?';
  if (i.cc) u += 'cc=' + encodeURIComponent(i.cc) + '&';
  u += 'subject=' + encodeURIComponent(sosSubject(sx)) + '&body=' + encodeURIComponent(sosBody(sx));
  return u;
}
function sosCurSx() { return sxByKey(S.sosSx) || SX[0]; }
/* 전화·메일 본문에 쓰는 짧은 위치 표기 */
function sosSayPlace() {
  const id = (S.trip && S.trip.id) || '';
  if (id.indexOf('cebu') === 0) return 'Seahorse Dive, Maribago, Mactan, Cebu';
  if (id.indexOf('leyte') === 0) return 'Padre Burgos, Leyte';
  return sosPlace();
}
function sosSayPlaceKo() {
  const id = (S.trip && S.trip.id) || '';
  if (id.indexOf('cebu') === 0) return '세부 막탄 마리바고 씨홀스 다이브';
  if (id.indexOf('leyte') === 0) return '레이테 파드레 부르고스';
  return (S.trip && S.trip.region) || '여행지';
}
function sosScriptEN(sx) {
  const i = sosInfo();
  let who = '';
  if (i.holder) who = 'My name is ' + i.holder + (i.policy ? ' and my member ID is ' + i.policy : '') + '.';
  else who = i.policy ? 'My member ID is ' + i.policy + '.' : 'My member ID is on my DiveAssure insurance card.';
  if (sxIsInj(sx)) {
    return 'Hello, I am a DiveAssure DiveSafe member. ' + who +
      ' I had a diving-related injury while diving at ' + sosSayPlace() + ': ' + sx.say + '.' +
      ' I am visiting a local clinic or hospital for treatment, and I am reporting this injury under my DiveSafe policy.' +
      ' Please tell me whether pre-authorization is needed and what documents I should get for the claim.';
  }
  return 'Hello, I am a DiveAssure DiveSafe member. ' + who +
    ' This is a diving emergency. I am currently at ' + sosSayPlace() + '.' +
    ' After diving, I have ' + sx.say + '.' +
    ' I need immediate medical evacuation and hospital or hyperbaric chamber pre-authorization. Please help me right now.';
}
function sosScriptKO(sx) {
  const i = sosInfo();
  const who = i.holder
    ? ('제 이름은 ' + i.holder + (i.policy ? ', 회원번호는 ' + i.policy : '') + '입니다.')
    : (i.policy ? ('회원번호는 ' + i.policy + '입니다.') : '회원번호는 다이브어슈어 카드에 있습니다.');
  if (sxIsInj(sx)) {
    return '안녕하세요, 저는 DiveAssure DiveSafe 회원입니다. ' + who +
      ' ' + sosSayPlaceKo() + '에서 다이빙하다 상해를 입었습니다. ' + sx.ko +
      ' 지금 현지 병원·클리닉에서 진료를 받으려고 합니다. 다이빙 중 생긴 상해로 보험에 신고합니다.' +
      ' 사전승인이 필요한지, 청구에 어떤 서류가 필요한지 알려 주세요.';
  }
  return '안녕하세요, 저는 DiveAssure DiveSafe 회원입니다. ' + who +
    ' 다이빙 사고입니다. 지금 ' + sosSayPlaceKo() + '에 있습니다. 다이빙 후 ' + sx.ko +
    ' 즉시 이송과 병원·감압챔버 사전승인이 필요합니다. 지금 도와주세요.';
}
function ansRow(label, big, sub) {
  return '<div class="ans"><span class="al">' + esc(label) + '</span><b>' + esc(big) + '</b>' +
    (sub ? '<i>' + esc(sub) + '</i>' : '') + '</div>';
}
/* 일반 다이빙 상해 — 보험 청구 필수 체크 (DiveSafe 약관: $500 초과 사전 통보 · 90일 내 청구) */
function sxClaimHTML() {
  return '<div class="claim"><div class="ch"><b>💳 보험 청구 필수 체크</b>' +
    '<span>하나를 놓치면 보상이 50%로 깎이거나 청구가 거절될 수 있습니다.</span></div>' +
    '<ol class="steps">' +
      '<li><b>진료비 $500(약 70만 원) 초과 예상 → Robin Assist 사전 통보</b><span>수술·입원·여러 번 진료가 필요해 보이면 <b>진료 전에</b> 먼저 알리세요. 미통보 시 <b>50% 본인 부담 또는 청구 거절</b>이 될 수 있습니다.</span></li>' +
      '<li><b>영수증에 진단명 · 치료 내역</b><span>접수·결제 때 <b>Diagnosis(진단명)</b>와 <b>Treatment(치료 내역)</b>를 영수증·진단서에 꼭 적어 달라고 요청하세요.</span></li>' +
      '<li><b>사고일로부터 90일 이내 청구</b><span>진단서·영수증·항공권을 챙겨 <b>www.diveassure.com</b> 에서 청구합니다.</span></li>' +
      '<li><b>“다이빙 중 생긴 상해”임을 의사에게 명확히</b><span>일반 외이도염·감기 같은 <b>비사고 질병은 보장 제외</b>입니다. 차트에 다이빙 중 발생한 상해로 기록돼야 합니다.</span></li>' +
    '</ol></div>';
}
function sosGuideHTML() {
  const sx = sosCurSx();
  const i = sosInfo();
  const inj = sxIsInj(sx);
  const canSpeak = !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
  const whoBig = (i.policy || i.holder)
    ? ((i.policy || '[ID]') + ' / ' + (i.holder || '[Name]'))
    : '내 정보에 이름·증권번호를 넣어 두세요';
  const steps = inj
    ? '<ol class="steps">' +
        '<li><b>다이빙 중단 · 상처 씻기</b><span>깨끗한 물로 씻고 소독하세요. 출혈은 깨끗한 천으로 눌러 멈추고, 해양생물에 쏘여 가시가 박혔으면 억지로 뽑지 말고 병원에서 빼 달라고 하세요.</span></li>' +
        '<li><b>현지 병원·클리닉 진료</b><span>접수할 때 <b>“This injury happened while scuba diving.”</b> 라고 말하고, 차트에 다이빙 상해로 적어 달라고 하세요.</span></li>' +
        '<li><b>상해 신고 메일</b><a class="steplink" data-act="sxmail" data-key="' + sx.key + '" href="' + esc(sosHref(sx)) + '">📧 DiveAssure 로 상해 신고 메일</a><span>제목은 <b>[Diving Injury Report]</b> · 참조(CC)로 내 메일에도 사본이 갑니다.</span></li>' +
        '<li><b>진료비가 커질 것 같으면 전화</b><a class="steplink call" href="tel:' + SOS_HOTLINE + '">📞 ' + SOS_HOTLINE_TXT + '</a><span>$500 초과가 예상되면 진료 전에 전화해 사전승인을 받으세요. 아래 영어 대본을 그대로 읽으면 됩니다.</span></li>' +
      '</ol>'
    : '<ol class="steps">' +
        '<li><b>즉시 다이빙 중단 · 100% 산소</b><span>보트·리조트 크루에게 <b>“Oxygen, please!”</b> 라고 말해 산소를 받으세요. 눕혀 안정하고, 의식이 흐리면 물·음식을 먹이지 않습니다.</span></li>' +
        '<li><b>응급 메일 보내기</b><a class="steplink" data-act="sxmail" data-key="' + sx.key + '" href="' + esc(sosHref(sx)) + '">📧 DiveAssure 로 사전승인 메일</a><span>제목은 <b>[URGENT]</b> · 참조(CC)로 내 메일에도 사본이 갑니다.</span></li>' +
        '<li><b>DiveAssure 핫라인 전화</b><a class="steplink call" href="tel:' + SOS_HOTLINE + '">📞 ' + SOS_HOTLINE_TXT + '</a><span>연결되면 아래 영어 대본을 그대로 읽거나 스피커로 들려주세요.</span></li>' +
      '</ol>';
  const answers = inj
    ? '<div class="answers"><div class="ah">상대방이 꼭 묻는 4가지 — 이대로 답하세요</div>' +
        ansRow('회원번호 · 이름', whoBig, 'Member ID / Name') +
        ansRow('현재 위치', 'I am at ' + sosSayPlace() + '.', 'Current location') +
        ansRow('상해 내용', 'While diving I had ' + sx.say + '.', 'Injury') +
        ansRow('진료 상황', 'I am at a local clinic / hospital. Please advise on pre-authorization.', 'Treatment — $500 넘으면 사전승인 요청') +
      '</div>'
    : '<div class="answers"><div class="ah">상대방이 꼭 묻는 4가지 — 이대로 답하세요</div>' +
        ansRow('회원번호 · 이름', whoBig, 'Member ID / Name') +
        ansRow('현재 위치', 'I am at ' + sosSayPlace() + '.', 'Current location') +
        ansRow('증상', 'After diving, I have ' + sx.say + '.', 'Symptoms') +
        ansRow('사고 상황', 'Symptoms started after diving. ' + (sx.key === 'breath' ? 'I need oxygen now.' : 'I am breathing oxygen / I need oxygen.'), 'Incident info — 산소를 이미 쓰고 있으면 앞문장, 아직이면 뒷문장') +
      '</div>';
  return '<div class="sxguide">' +
    '<div class="gtag">' + (inj ? '보험 청구 체크 · ' : '현장 응급 매뉴얼 · ') + esc(sx.label) + '</div>' +
    (inj ? sxClaimHTML() : '') +
    (inj ? '<div class="gtag" style="margin-top:10px">현장 · 진료 순서</div>' : '') +
    steps +
    '<div class="script">' +
      '<div class="sh"><b>📞 전화용 영어 대본</b>' +
      (canSpeak ? '<button class="spk" data-act="sxspk">🔊 영어로 읽어주기</button>' : '') + '</div>' +
      '<p class="en" id="sxscript">' + esc(sosScriptEN(sx)) + '</p>' +
      '<div class="ko">' + esc(sosScriptKO(sx)) + '</div>' +
      '<div class="btns"><button class="tool" data-act="sxspkcopy">대본 복사</button>' +
      (canSpeak ? '' : '<span class="nospk">이 브라우저는 읽어주기를 지원하지 않습니다 — 대본을 그대로 보여 주세요.</span>') +
      '</div>' +
    '</div>' +
    answers +
    '</div>';
}
function paintSosGuide() {
  const el = $('sosguide');
  if (!el) return;
  el.innerHTML = S.sosOpen ? sosGuideHTML() : '';
  document.querySelectorAll('#main .sxbtn').forEach(function (b) {
    b.classList.toggle('on', b.getAttribute('data-key') === S.sosSx);
  });
}
function speakScript(btn) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { toast('이 브라우저는 영어 읽어주기를 지원하지 않습니다'); return; }
  const synth = window.speechSynthesis;
  if (synth.speaking) {
    synth.cancel();
    if (btn) btn.textContent = '🔊 영어로 읽어주기';
    return;
  }
  const u = new SpeechSynthesisUtterance(sosScriptEN(sosCurSx()));
  u.lang = 'en-US';
  u.rate = 0.9;
  u.onend = function () { if (btn) btn.textContent = '🔊 영어로 읽어주기'; };
  u.onerror = function () { if (btn) btn.textContent = '🔊 영어로 읽어주기'; };
  if (btn) btn.textContent = '⏹ 멈추기';
  synth.cancel();
  synth.speak(u);
}
function sosLine(i) {
  return '메일에 들어갈 내 정보 · 이름 ' + (i.holder ? '<b>' + esc(i.holder) + '</b>' : '—') +
    ' · 증권 ' + (i.policy ? '<b>' + esc(i.policy) + '</b>' : '—') +
    ' · 참조 ' + (i.cc ? '<b>' + esc(i.cc) + '</b>' : '없음') +
    ' · <span class="lnk" data-act="sxinfo">고치기</span>';
}
function sxGroupHTML(g, title, sub) {
  const arr = SX.filter(function (x) { return x.g === g; });
  return '<div class="sxgrp"><div class="sxgh"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></div>' +
    '<div class="sxgrid">' + arr.map(function (x) {
      return '<a class="sxbtn' + (x.g === 'inj' ? ' inj' : '') + (x.key === S.sosSx ? ' on' : '') + '" data-act="sxmail" data-key="' + x.key + '" href="' + esc(sosHref(x)) + '">' +
        '<span><b>' + esc(x.label) + '</b><i>' + esc(x.sub) + '</i></span><span class="ar">메일 ›</span></a>';
    }).join('') + '</div></div>';
}
function sosQuickCard() {
  const cur = sosCurSx();
  return '<div class="card sosx"><div class="daytag">EMERGENCY · INJURY · MAIL + CALL</div>' +
    '<h2>🚨 다이빙 응급 · 상해 보험 신고 (DiveAssure)</h2>' +
    '<p class="hint">증상을 고르면 <b>' + SOS_TO + '</b> 으로 영문 신고 메일이 바로 열리고, <b>현장 매뉴얼·청구 체크·전화용 영어 대본</b>이 아래에 펼쳐집니다. 응급은 <b>[URGENT] 사전승인 요청</b>, 일반 상해는 <b>[Diving Injury Report] 청구 접수 통보</b>로 나갑니다. <b>호흡곤란·의식저하는 메일보다 현장 산소·911/핫라인 전화가 먼저입니다.</b></p>' +
    sxGroupHTML('em', '🚨 즉시 응급', 'EMERGENCY · 산소 · 응급실 · 핫라인') +
    sxGroupHTML('inj', '🩹 일반 다이빙 상해', 'INJURY · 병원 진료 · 보험 청구') +
    '<p class="sxline" id="sosline">' + sosLine(sosInfo()) + '</p>' +
    '<div class="callblock">' +
      '<a class="callbig" href="tel:' + SOS_HOTLINE + '">📞 DiveAssure 24시간 핫라인 바로 전화<small>' + SOS_HOTLINE_TXT + '</small></a>' +
      '<a class="call911" href="tel:911">🚑 현지 응급 911 바로 전화</a>' +
    '</div>' +
    '<div id="sosguide">' + (S.sosOpen ? sosGuideHTML() : '') + '</div>' +
    '<div class="sxbody"><button class="tool" data-act="sxcopy">📋 ' + esc(cur.label) + ' 영문 내용 복사</button>' +
      '<details><summary>영문 메일 내용 보기</summary><textarea id="sxtext" rows="9" readonly>' + esc(sosBody(cur)) + '</textarea></details></div>' +
    '<p class="hint" style="margin-top:8px">메일 앱이 안 열리면 복사 버튼으로 영문을 복사해 <b>' + SOS_TO + '</b> 로 보내세요. 제목은 응급 <b>[URGENT]</b> · 일반 상해 <b>[Diving Injury Report]</b> 로 시작합니다.</p>' +
    '</div>';
}
function sosField(label, key, val, ph) {
  const email = (key === 'ccEmail');
  return '<label class="field"><span>' + esc(label) + '</span><input data-sosfield="' + key + '" value="' + esc(val || '') + '" ' +
    'placeholder="' + esc(ph) + '" type="' + (email ? 'email" inputmode="email' : 'text') + '" ' +
    'autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label>';
}
function sosInfoCard() {
  const v = sosInfo();
  return '<div class="card" id="myinfo"><div class="daytag">MY INFO · 이 기기에만 저장</div><h2>내 정보</h2>' +
    '<p class="hint">여기 넣은 이름·증권번호·참조 이메일이 응급 메일에 자동으로 들어갑니다. 공개 저장소에 올라가지 않고 <b>이 폰에만</b> 저장되며, 두 여행 모두에 같이 씁니다.</p>' +
    '<div class="fields">' +
      sosField('증권 · 플랜 번호', 'policy', v.policy, 'DiveAssure 플랜 번호') +
      sosField('영문 이름', 'holder', v.holder, '예: HONG GILDONG') +
      sosField('참조 이메일 (CC)', 'ccEmail', v.cc, '예: name@gmail.com') +
    '</div></div>';
}
/* 입력하는 동안 버튼의 mailto 링크와 복사본을 바로 맞춥니다. */
function paintSosMail() {
  const cur = sosCurSx();
  const b = document.querySelector('#main [data-act="sxcopy"]');
  if (b) b.textContent = '📋 ' + cur.label + ' 영문 내용 복사';
  const ta = $('sxtext');
  if (ta) ta.value = sosBody(cur);
}
function refreshSosLinks() {
  if (S.sosOpen) paintSosGuide();
  const ic = $('inscard');
  if (ic && S.ins && S.ins.name) ic.innerHTML = insInner(S.ins);
  document.querySelectorAll('#main [data-act="sxmail"]').forEach(function (a) {
    const sx = SX.filter(function (x) { return x.key === a.getAttribute('data-key'); })[0];
    if (sx) a.setAttribute('href', sosHref(sx));
  });
  const line = $('sosline');
  if (line) line.innerHTML = sosLine(sosInfo());
  paintSosMail();
}
function copySosMail() {
  const cur = sosCurSx();
  copyText(sosBody(cur)).then(function (ok) {
    if (ok) toast('영문 메일 내용을 복사했습니다 — ' + SOS_TO + ' 로 붙여 넣으세요');
    else toast('복사가 막혔습니다. 영문 메일 내용 보기에서 길게 눌러 복사하세요');
  });
}

function insInner(ins) {
  const pv = sosInfo();
  return '<div class="daytag">DIVE INSURANCE</div><h2>' + esc(ins.name) + (ins.plan ? ' · ' + esc(ins.plan) : '') + '</h2>' +
    '<div class="rows"><div><span>긴급</span><span>' + esc(ins.agent || '') + '</span></div>' +
    (pv.policy ? '<div><span>증권</span><span>' + esc(pv.policy) + '</span></div>' : '') +
    (pv.holder ? '<div><span>가입자</span><span>' + esc(pv.holder) + '</span></div>' : '') + '</div>' +
    (ins.phones || []).map(function (p) {
      return '<div class="btns"><a class="res" href="tel:' + esc(String(p[1]).replace(/[^\d+]/g, '')) + '">' + esc(p[0]) + ' ' + esc(p[1]) + '</a></div>';
    }).join('') +
    (ins.email ? '<div class="btns"><a href="mailto:' + esc(ins.email) + '">' + esc(ins.email) + '</a></div>' : '') +
    (!pv.policy ? '<p class="hint" style="margin-top:10px">' + esc(ins.privateHint || '') + '</p>' : '') +
    '<div class="say">전화하면 이렇게: “I’m a ' + esc(ins.name) + ' member.”' +
    (pv.holder ? ' / “My name is <b>' + esc(pv.holder) + '</b>.”' : '') +
    (pv.policy ? ' / “Plan number <b>' + esc(pv.policy) + '</b>.”' : '') + '</div>';
}

function panelSos() {
  const so = S.trip.sos || {};
  const ins = S.ins || {};
  const out = [];
  out.push(sosQuickCard());   // 응급 순간에 가장 먼저 손이 가도록 맨 위에
  if ((so.tips || []).length) out.push('<div class="warn"><b>다이빙 사고가 나면</b><br>' + so.tips.map(esc).join('<br>') + '</div>');
  if (ins.name) out.push('<div class="card" id="inscard">' + insInner(ins) + '</div>');
  out.push(sosInfoCard());
  const grp = function (title, arr) {
    if (!arr || !arr.length) return '';
    return '<div class="card"><h2>' + esc(title) + '</h2>' + arr.map(function (x) {
      const tel = String(x.phone || '').replace(/[^\d+]/g, '');
      return '<div style="padding:9px 0;border-top:1px solid var(--line)"><b>' + esc(x.name) + '</b>' +
        (x.note ? '<div class="nt">' + esc(x.note) + '</div>' : '') +
        (x.address ? '<div class="nt">' + esc(x.address) + '</div>' : '') +
        '<div class="btns">' + (tel.length >= 3 ? '<a class="res" href="tel:' + esc(tel) + '">' + esc(x.phone) + '</a>' : '') +
        (x.email ? '<a href="mailto:' + esc(x.email) + '">메일</a>' : '') +
        (x.address ? '<a href="' + mapsFor(x.name + ' ' + x.address) + '" target="_blank" rel="noopener">지도</a>' : '') + '</div></div>';
    }).join('') + '</div>';
  };
  out.push(grp('보험 긴급', so.insurer));
  out.push(grp('감압 챔버', so.chamber));
  out.push(grp('응급실', so.hospital));
  out.push(grp('대사관 · 영사', so.embassy));
  out.push(grp('긴급 번호', so.local));
  if (so.verified) out.push('<p class="hint">' + esc(so.verified) + ' 확인 · 출발 전에 전화번호를 다시 확인하세요.</p>');
  return out.join('');
}

/* ── 동작 ─────────────────────────────────────────────── */
function toggleCheck(name) {
  if (S.state.checks[name]) delete S.state.checks[name];
  else S.state.checks[name] = true;
  saveState();
  const main = $('main');
  if (S.tab === 'bag' && main && main.querySelector('.ck')) paintBag();
  else render();
}
/* 찜 토글도 그 카드와 상단 숫자만 고칩니다. 찜 탭은 목록이 달라지므로 다시 그리고, 스크롤은 유지됩니다. */
function paintPick(id) {
  const on = !!S.state.picks[id];
  document.querySelectorAll('#main [data-act="pick"]').forEach(function (b) {
    if (b.dataset.id !== id) return;
    b.classList.toggle('on', on);
    b.textContent = on ? '★ 찜함' : '☆ 찜';
    const pk = b.closest('.pk');
    if (pk) pk.classList.toggle('chosen', on);
  });
  paintStats();
  paintTabCounts();
  if (S.tab === 'chosen') render();
}
function paintTabCounts() {
  document.querySelectorAll('#tabs button[data-act="tab"]').forEach(function (b) {
    const n = tabN(b.dataset.tab);
    let s = b.querySelector('.n');
    if (n) {
      if (!s) { s = document.createElement('span'); s.className = 'n'; b.appendChild(s); }
      if (s.textContent !== String(n)) s.textContent = n;
    } else if (s) { s.parentNode.removeChild(s); }
  });
}
function editFlight() {
  const f = S.trip.flights || {};
  const which = prompt('어느 편을 고칠까요? out = 가는 편, back = 오는 편', 'out');
  if (which !== 'out' && which !== 'back') return;
  const fl = f[which]; if (!fl) return;
  const cur = (S.state.flight || {})[which] || {};
  const dep = prompt(fl.code + ' ' + mmdd(fl.date) + ' 출발 시각 (현지 시각 HH:MM)', cur.dep || fl.dep || '');
  if (dep === null) return;
  const arr = prompt('도착 시각 (현지 시각 HH:MM, 모르면 비워 두기)', cur.arr || fl.arr || '');
  if (arr === null) return;
  const pnr = prompt('예약번호 (이 기기에만 저장, 없으면 비워 두기)', cur.pnr || fl.pnr || '');
  if (pnr === null) return;
  S.state.flight = S.state.flight || {};
  S.state.flight[which] = { dep: String(dep).trim(), arr: String(arr).trim(), pnr: String(pnr).trim() };
  saveState(); render(); toast('항공편 정보를 저장했습니다');
}
document.addEventListener('input', function (e) {
  const el = e.target;
  if (!el || !el.getAttribute || !el.getAttribute('data-sosfield') || !S.state) return;
  saveSosInfo(el.getAttribute('data-sosfield'), String(el.value || '').trim());  // 동기화에는 올라가지 않습니다
  refreshSosLinks();
});
function addItem() {
  const inp = $('aname'); if (!inp) return;
  const n = (inp.value || '').trim();
  const sel = $('acat');
  const c = (sel && sel.value) || '기타';
  if (!n) { $('aname').focus(); return; }
  const list = itemsList().slice();
  if (list.some(function (x) { return x[1] === n; })) { toast('이미 있는 항목입니다'); return; }
  list.push([c, n]);
  S.state.items = list;
  const fm = bagFoldMap();
  if (fm[c]) { delete fm[c]; saveBagFold(fm); }   // 넣은 카테고리는 펼쳐 둡니다
  saveState(); render(); toast('추가했습니다');
}
function delItem(name) {
  if (!confirm('"' + name + '" 를 목록에서 뺄까요?')) return;
  const list = itemsList().filter(function (x) { return x[1] !== name; });
  S.state.items = list;
  delete S.state.checks[name];
  saveState(); render();
}

document.addEventListener('click', function (e) {
  const t = (e.target && e.target.closest) ? e.target.closest('[data-act]') : null;
  if (!t) return;
  const act = t.dataset.act;
  if (act === 'tab') { S.tab = t.dataset.tab; renderTop(); }
  else if (act === 'gcat') { S.gcat = t.dataset.key; renderTop(); }
  else if (act === 'qcat') {
    S.qcat = t.dataset.key;
    if ($('q')) S.q = $('q').value;
    document.querySelectorAll('#main .chiprow .chip[data-act="qcat"]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.key === S.qcat);
    });
    runSearch();
  }
  else if (act === 'find' || act === 'retry') {
    runSearch($('q') ? $('q').value : '');
  }
  else if (act === 'addplace') { addPlace(Number(t.dataset.i)); }
  else if (act === 'delmine') { delMine(t.dataset.id); }
  else if (act === 'export') { exportMine(); }
  else if (act === 'setcenter') { changeCenter(); }
  else if (act === 'resetcenter') { setMyCenter(null); S.qres = []; S.qdone = false; render(); toast('숙소 기준으로 돌렸습니다'); }
  else if (act === 'trip') { loadTrip(t.dataset.id).then(renderTop).catch(function (err) { S.err = String(err); render(); }); }
  else if (act === 'check') { toggleCheck(t.dataset.name); }
  else if (act === 'edititem') { startEdit(t.dataset.name, t); }
  else if (act === 'fold') { toggleFold(t.dataset.cat); }
  else if (act === 'foldall') { foldAll(); }
  else if (act === 'delitem') { delItem(t.dataset.name); }
  else if (act === 'additem') { addItem(); }
  else if (act === 'pick') {
    const id = t.dataset.id;
    if (S.state.picks[id]) delete S.state.picks[id]; else S.state.picks[id] = true;
    saveState(); paintPick(id);
  }
  else if (act === 'editflight') { editFlight(); }
  else if (act === 'sxmail') {
    // 맨 앞 mailto 링크는 그대로 열리게 두고, 상태만 기록해 매뉴얼·대본을 펼칩니다.
    const key = sxKey(t.getAttribute('data-key') || 'dcs') || 'dcs';
    const changed = (S.sosSx !== key) || !S.sosOpen;
    S.sosSx = key;
    S.sosOpen = true;
    try { localStorage.setItem('sosSx', key); localStorage.setItem('sosOpen', '1'); } catch (e) {}
    if (changed) {
      if (window.speechSynthesis && window.speechSynthesis.speaking) window.speechSynthesis.cancel();
      paintSosGuide();
    }
    paintSosMail();
  }
  else if (act === 'sxcopy') { copySosMail(); }
  else if (act === 'sxspk') { speakScript(t); }
  else if (act === 'sxspkcopy') {
    copyText(sosScriptEN(sosCurSx())).then(function (ok) {
      toast(ok ? '영어 대본을 복사했습니다' : '복사가 막혔습니다 — 화면의 대본을 길게 눌러 복사하세요');
    });
  }
  else if (act === 'sxinfo') {
    const el = $('myinfo');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  else if (act === 'sync') { Sync.setup(); }
});

document.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && e.target && e.target.id === 'q') { e.preventDefault(); runSearch(e.target.value); }
  if (e.key === 'Enter' && e.target && e.target.id === 'aname') addItem();
});

/* 길게 눌러 내가 담은 곳 빼기 */
let lpTimer = null;
document.addEventListener('pointerdown', function (e) {
  const el = e.target && e.target.closest ? e.target.closest('[data-mine]') : null;
  if (!el) return;
  if (e.target.closest('a,button,input,textarea,select')) return;
  clearTimeout(lpTimer);
  lpTimer = setTimeout(function () {
    lpTimer = null;
    const id = el.getAttribute('data-mine');
    if (id && S.my.some(function (p) { return p.id === id; })) {
      if (confirm('이 장소를 담은 목록에서 뺄까요?')) delMine(id, true);
    }
  }, 650);
});
['pointerup', 'pointercancel', 'pointermove', 'scroll'].forEach(function (ev) {
  document.addEventListener(ev, function () { clearTimeout(lpTimer); lpTimer = null; }, true);
});

/* ── 동기화(선택) ─────────────────────────────────────── */
let syncTimer = null;
function scheduleSync() {
  if (!window.Sync || !S.trip) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(function () {
    Sync.push(S.trip.id, {
      checks: S.state.checks,
      picks: S.state.picks,
      memo: S.state.memo,
      items: S.state.items,
      flight: S.state.flight,
      // 증권번호·가입자 이름은 기본으로 올리지 않습니다(공개 저장소 대비)
      pending: pendingList(),
      done: itemsList().length - pendingList().length,
      total: itemsList().length,
      updatedAt: S.state.updatedAt,
      updatedISO: new Date(S.state.updatedAt).toISOString()
    });
  }, 800);
}

/* ── 시작 ─────────────────────────────────────────────── */
async function boot() {
  const sosIn = sosParseHash();   // #sos=… 로 실려 온 내 정보 — 서버로 가지 않고 주소에만 있습니다
  if (sosIn) sosStore(sosIn);     // 데이터보다 먼저 폰에 저장하고, 주소창에서는 즉시 지웁니다
  let sosNew = !!sosIn;
  try { if (sessionStorage.getItem('sosJustIn') === '1') sosNew = true; } catch (e) {}
  try {
    S.idx = await loadJSON('data/trips.json');
    S.items = await loadJSON('data/items/dive-default.json').catch(function () { return { items: [], categories: [] }; });
    S.ins = await loadJSON('data/insurance.json').catch(function () { return null; });
    const last = localStorage.getItem('lastTrip');
    try {
      const lsx = sxKey(localStorage.getItem('sosSx') || '');
      if (lsx) S.sosSx = lsx;
      S.sosOpen = localStorage.getItem('sosOpen') === '1';
    } catch (e) {}
    const first = (S.idx.trips || [])[0];
    const id = (S.idx.trips || []).some(function (x) { return x.id === last; }) ? last : (first && first.id);
    if (!id) { S.err = '여행 목록이 비었습니다'; render(); if (sosNew) toast('보험 내 정보가 이 기기에 저장됐습니다'); return; }
    await loadTrip(id);
    if (sosNew) {
      if (sosIn) sosApplyState(sosIn);
      S.tab = 'sos'; wantTop = true;
    }
    render();
    if (sosNew) {
      try { sessionStorage.removeItem('sosJustIn'); } catch (e) {}
      toast('보험 내 정보가 이 기기에 저장됐습니다');
    }
    if ('serviceWorker' in navigator) {
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (hadController && !window.__swReloaded) { window.__swReloaded = true; location.reload(); }
      });
      try { await navigator.serviceWorker.register('sw.js'); } catch (e) {}
    }
  } catch (err) {
    S.err = String(err);
    render();
    if (sosNew) toast('보험 내 정보가 이 기기에 저장됐습니다');
  }
}

/* 앱을 켜 둔 채로 같은 링크를 다시 눌러도 바로 저장되게 합니다. */
window.addEventListener('hashchange', function () {
  const o = sosParseHash();
  if (!o) return;
  sosStore(o);
  sosApplyState(o);
  if (S.trip) { S.tab = 'sos'; render(); }
  toast('보험 내 정보가 이 기기에 저장됐습니다');
});

document.addEventListener('visibilitychange', function () {
  if (document.hidden || !S.trip) return;
  Sync.pull(S.trip.id, S.state).then(function (remote) {
    if (remote && remote.updatedAt > (S.state.updatedAt || 0)) {
      S.state = Object.assign(S.state, remote);
      render(); toast('최신 체크 상태로 맞췄어요');
    }
  }).catch(function () {});
});

boot();
