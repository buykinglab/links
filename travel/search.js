/**
 * search.js — 주변 장소 찾기 (OpenStreetMap, API 키 없음)
 *
 *   이름 검색 : Nominatim  /search?format=jsonv2&viewbox=...&bounded=1
 *               + 결과가 적으면 Overpass 이름 검색으로 보충
 *   카테고리  : Overpass   /api/interpreter  (around:반경,중심)[태그]
 *
 * 브라우저에서 CORS 허용(*). 호출 제한을 지키려고 요청 사이를 띄우고,
 * 같은 검색은 15분 캐시. 실패는 {kind:'busy'|'net'} 로 던지고 앱은 안 멈춤.
 */
(function () {
  'use strict';

  var ENDPOINTS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter'
  ];
  var NOMINATIM = 'https://nominatim.openstreetmap.org/search';

  /* Overpass가 붐벨 때 이름 검색에 쓸 대표 낱말 */
  var KEYWORDS = { '맛집': 'restaurant', '카페': 'cafe', '쇼핑': 'mall', '마사지': 'massage',
    '관광': 'attraction', '다이빙': 'diving' };
  function normc(s) { return String(s || '').toLowerCase(); }

  /* 검색 카테고리 → Overpass 태그. place 는 앱 장소 카테고리 이름 */
  var CATS = {
    '맛집': {
      place: '맛집', radius: 6000,
      filters: ['["amenity"~"^(restaurant|fast_food|food_court)$"]']
    },
    '카페': {
      place: '카페', radius: 6000,
      filters: ['["amenity"~"^(cafe|ice_cream)$"]']
    },
    '쇼핑': {
      place: '쇼핑', radius: 15000,
      filters: ['["shop"~"^(mall|department_store|supermarket)$"]']
    },
    '마사지': {
      place: '마사지', radius: 6000,
      filters: ['["shop"="massage"]', '["leisure"="spa"]', '["amenity"="spa"]']
    },
    '관광': {
      place: '관광', radius: 20000,
      filters: ['["tourism"~"^(attraction|museum|viewpoint|theme_park|zoo|aquarium)$"]',
        '["leisure"~"^(water_park|nature_reserve)$"]']
    },
    '다이빙': {
      place: '다이빙', radius: 25000,
      filters: ['["sport"="scuba_diving"]', '["shop"="scuba_diving"]']
    }
  };

  /* ── 호출 간격·캐시 ─────────────────────────────────── */
  var nextAt = { ov: 0, nom: 0 };
  function throttle(kind, ms) {
    var now = Date.now();
    var wait = Math.max(0, (nextAt[kind] || 0) - now);
    nextAt[kind] = Math.max(now, nextAt[kind] || 0) + ms;
    return new Promise(function (r) { setTimeout(r, wait); });
  }
  function hash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) & 0x7fffffff;
    return h.toString(36);
  }
  function cacheGet(k) {
    try {
      var c = JSON.parse(localStorage.getItem(k) || 'null');
      if (c && Date.now() - c.t < 15 * 60 * 1000) return c.v;
    } catch (e) {}
    return null;
  }
  function cacheSet(k, v) {
    try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), v: v })); } catch (e) {}
  }

  /* ── 거리 ─────────────────────────────────────────── */
  function km(a, b, c, d) {
    var R = 6371, rad = Math.PI / 180;
    var dLat = (c - a) * rad, dLon = (d - b) * rad;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a * rad) * Math.cos(c * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(s));
  }
  function distOf(center, lat, lon) {
    var d = km(center[0], center[1], lat, lon);
    if (d <= 1.2) return { km: Math.round(d * 10) / 10, min: Math.max(1, Math.round(d / 0.08)), mode: 'walk' };
    return { km: Math.round(d * 10) / 10, min: Math.max(3, Math.round(d * 3.5)), mode: 'drive' };
  }

  /* ── 태그 → 보여 줄 말 ─────────────────────────────── */
  var KIND = {
    'amenity:restaurant': '음식점', 'amenity:fast_food': '패스트푸드', 'amenity:food_court': '푸드코트',
    'amenity:cafe': '카페', 'amenity:ice_cream': '아이스크림', 'amenity:spa': '스파',
    'amenity:pharmacy': '약국', 'amenity:hospital': '병원', 'amenity:clinic': '의원',
    'amenity:bank': '은행', 'amenity:bureau_de_change': '환전소', 'amenity:atm': 'ATM',
    'shop:mall': '쇼핑몰', 'shop:department_store': '백화점', 'shop:supermarket': '슈퍼',
    'shop:massage': '마사지', 'shop:scuba_diving': '다이빙숍', 'shop:gift': '기념품',
    'shop:souvenir': '기념품', 'shop:convenience': '편의점',
    'leisure:spa': '스파', 'leisure:water_park': '워터파크', 'leisure:nature_reserve': '자연보호구역',
    'tourism:attraction': '명소', 'tourism:museum': '박물관', 'tourism:viewpoint': '전망대',
    'tourism:theme_park': '테마파크', 'tourism:zoo': '동물원', 'tourism:aquarium': '아쿠아리움',
    'sport:scuba_diving': '스쿠버다이빙'
  };
  function kindOf(t) {
    var keys = ['amenity', 'shop', 'leisure', 'tourism', 'sport'];
    for (var i = 0; i < keys.length; i++) {
      var v = t[keys[i]];
      if (v && KIND[keys[i] + ':' + v]) return KIND[keys[i] + ':' + v];
    }
    if (t.cuisine) return String(t.cuisine).split(';')[0];
    return '';
  }
  function catOf(t) {
    var a = t.amenity || '', s = t.shop || '', l = t.leisure || '', tu = t.tourism || '', sp = t.sport || '';
    if (a === 'restaurant' || a === 'fast_food' || a === 'food_court') return '맛집';
    if (a === 'cafe' || a === 'ice_cream') return '카페';
    if (a === 'pharmacy') return '약국';
    if (a === 'hospital' || a === 'clinic') return '응급병원';
    if (a === 'bureau_de_change') return '환전';
    if (a === 'bank' || a === 'atm') return 'ATM';
    if (s === 'mall' || s === 'department_store' || s === 'supermarket') return '쇼핑';
    if (s === 'massage' || l === 'spa' || a === 'spa') return '마사지';
    if (s === 'gift' || s === 'souvenir') return '쇼핑템';
    if (s === 'scuba_diving' || sp === 'scuba_diving') return '다이빙';
    if (tu || l === 'water_park' || l === 'nature_reserve') return '관광';
    return '';
  }
  function addrOf(t) {
    var parts = [];
    if (t['addr:housenumber'] && t['addr:street']) parts.push(t['addr:housenumber'] + ' ' + t['addr:street']);
    else if (t['addr:street']) parts.push(t['addr:street']);
    if (t['addr:district'] || t['addr:suburb']) parts.push(t['addr:district'] || t['addr:suburb']);
    if (t['addr:city'] || t['addr:town'] || t['addr:village']) parts.push(t['addr:city'] || t['addr:town'] || t['addr:village']);
    return parts.join(', ');
  }

  /* ── 네트워크 ─────────────────────────────────────── */
  function timed(url, opt, ms) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, ms);
    opt = opt || {};
    if (ctl) opt.signal = ctl.signal;
    return fetch(url, opt).then(function (r) {
      clearTimeout(t);
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r;
    }, function (e) { clearTimeout(t); throw e; });
  }

  function overpass(query) {
    var body = 'data=' + encodeURIComponent(query);
    var started = Date.now();
    var BUDGET = 18000;
    var i = 0;
    function attempt() {
      if (i >= ENDPOINTS.length || Date.now() - started > BUDGET) {
        var e = new Error('busy'); e.kind = 'busy'; throw e;
      }
      var ep = ENDPOINTS[i++];
      return throttle('ov', 1200).then(function () {
        return timed(ep, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: body
        }, 12000);
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.elements) throw new Error('bad');
        return j.elements;
      }).catch(function () { return attempt(); });
    }
    return attempt();
  }

  function nominatim(q, center, limit) {
    var pad = 0.22; // 약 20km
    var vb = [center[1] - pad, center[0] + pad, center[1] + pad, center[0] - pad].join(',');
    var url = NOMINATIM + '?format=jsonv2&addressdetails=0&extratags=1&limit=' + (limit || 20) +
      '&accept-language=ko,en&q=' + encodeURIComponent(q) +
      '&viewbox=' + vb + '&bounded=1';
    return throttle('nom', 1100).then(function () {
      return timed(url, { method: 'GET' }, 15000);
    }).then(function (r) { return r.json(); }).then(function (j) {
      return Array.isArray(j) ? j : [];
    });
  }

  /* ── 정리 ─────────────────────────────────────────── */
  function fromEl(el, cat) {
    var t = el.tags || {};
    if (!t.name) return null;
    var lat = el.lat != null ? el.lat : (el.center && el.center.lat);
    var lon = el.lon != null ? el.lon : (el.center && el.center.lon);
    if (lat == null || lon == null) return null;
    return {
      name: t.name,
      cat: cat || catOf(t),
      kind: kindOf(t),
      lat: lat, lon: lon,
      address: addrOf(t),
      phone: t.phone || t['contact:phone'] || t.mobile || '',
      hours: t.opening_hours || '',
      website: t.website || t['contact:website'] || '',
      osm: el.type + '/' + el.id
    };
  }
  function fromNom(r) {
    var t = r.extratags || {};
    var name = r.name || String(r.display_name || '').split(',')[0];
    if (!name) return null;
    return {
      name: name,
      cat: catOf({ amenity: r.category === 'amenity' ? r.type : '', shop: r.category === 'shop' ? r.type : '',
        leisure: r.category === 'leisure' ? r.type : '', tourism: r.category === 'tourism' ? r.type : '',
        sport: r.category === 'sport' ? r.type : '' }),
      kind: '',
      lat: parseFloat(r.lat), lon: parseFloat(r.lon),
      address: r.display_name || '',
      phone: t.phone || t['contact:phone'] || '',
      hours: t.opening_hours || '',
      website: t.website || '',
      osm: (r.osm_type || '') + '/' + (r.osm_id || '')
    };
  }
  function finish(items, center, limit) {
    var seen = {}, out = [];
    items.forEach(function (x) {
      if (!x || !x.name) return;
      var k = String(x.osm || '') || (x.name + '|' + Math.round(x.lat * 1000) + ',' + Math.round(x.lon * 1000));
      if (seen[k]) return;
      seen[k] = 1;
      x.dist = distOf(center, x.lat, x.lon);
      out.push(x);
    });
    out.sort(function (a, b) { return a.dist.km - b.dist.km; });
    return out.slice(0, limit || 20);
  }

  function ovNameQuery(text, center, radius, filters) {
    var t = String(text).replace(/[\\"]/g, ' ').slice(0, 48);
    var q = '[out:json][timeout:25];(';
    if (filters && filters.length) {
      filters.forEach(function (f) {
        q += 'nwr(around:' + radius + ',' + center[0] + ',' + center[1] + ')[' + f.slice(1, -1) + ']["name"~"' + t + '",i];';
      });
    } else {
      q += 'nwr(around:' + radius + ',' + center[0] + ',' + center[1] + ')["name"~"' + t + '",i];';
    }
    return q + ');out center 40;';
  }

  /* ── 공개 ─────────────────────────────────────────── */
  function search(o) {
    o = o || {};
    var center = o.center || [11.2440, 125.0030];
    var text = String(o.text || '').trim();
    var cat = o.cat || '';
    if (!text && !cat) return Promise.resolve({ items: [] });
    var key = 'ps.' + hash(center[0].toFixed(3) + ',' + center[1].toFixed(3) + '|' + cat + '|' + text.toLowerCase());
    var hit = cacheGet(key);
    if (hit) return Promise.resolve(hit);

    var job;
    if (cat && CATS[cat]) {
      var def = CATS[cat];
      if (text) {
        job = overpass(ovNameQuery(text, center, def.radius, def.filters)).then(function (els) {
          return els.map(function (el) { return fromEl(el, def.place); });
        });
        /* 이름+카테고리 결과가 없으면 카테고리 주변 목록으로 대신 */
        job = job.then(function (list) {
          var done = finish(list, center, 25);
          if (done.length) return done;
          return overpass(aroundQuery(def, center)).then(function (els) {
            return finish(els.map(function (el) { return fromEl(el, def.place); }), center, 25);
          });
        });
      } else {
        job = overpass(aroundQuery(def, center)).then(function (els) {
          return finish(els.map(function (el) { return fromEl(el, def.place); }), center, 25);
        });
      }
      /* Overpass 가 붐벨 때 — 이름 검색으로 대신 찾아 준다 */
      job = job.catch(function (e) {
        if (!(e && e.kind === 'busy')) throw e;
        var kw = KEYWORDS[cat];
        if (!kw) throw e;
        return nominatim(text || kw, center, 25).then(function (rows) {
          var list = finish(rows.map(fromNom), center, 25).filter(function (x) {
            return x.cat === def.place || normc(x.name).indexOf(kw) >= 0;
          });
          if (!list.length) throw e;
          return list;
        }).catch(function () { throw e; });
      });
    } else {
      /* 이름만 — Nominatim 먼저. 한 곳이라도 나오면 그대로 보여 주고,
         아예 없을 때만 Overpass 이름 검색으로 보충한다(느리고 붐빕 수 있음) */
      job = nominatim(text, center, 20).then(function (rows) {
        return finish(rows.map(fromNom), center, 25);
      }).catch(function () { return []; }).then(function (list) {
        if (list.length) return list;
        return overpass(ovNameQuery(text, center, 15000, null)).then(function (els) {
          return finish(els.map(function (el) { return fromEl(el, ''); }), center, 25);
        });
      });
    }

    return job.then(function (items) {
      var res = { items: items };
      cacheSet(key, res);
      return res;
    });
  }

  function aroundQuery(def, center) {
    var q = '[out:json][timeout:25];(';
    def.filters.forEach(function (f) {
      q += 'nwr(around:' + def.radius + ',' + center[0] + ',' + center[1] + ')[' + f.slice(1, -1) + '];';
    });
    return q + ');out center 60;';
  }

  /* 중심 바꾸기: 이름 → 첫 좌표 */
  function geocode(text, near) {
    var q = String(text || '').trim();
    if (!q) return Promise.resolve(null);
    var url = NOMINATIM + '?format=jsonv2&limit=5&accept-language=ko,en&q=' + encodeURIComponent(q);
    if (near) url += '&viewbox=' + [near[1] - 1.5, near[0] + 1.5, near[1] + 1.5, near[0] - 1.5].join(',') + '&bounded=1';
    var go = function (u) {
      return throttle('nom', 1100).then(function () {
        return timed(u, { method: 'GET' }, 15000);
      }).then(function (r) { return r.json(); }).then(function (j) { return Array.isArray(j) ? j : []; });
    };
    return go(url).catch(function () { return []; }).then(function (rows) {
      if (!rows.length && near) return go(NOMINATIM + '?format=jsonv2&limit=5&accept-language=ko,en&q=' + encodeURIComponent(q));
      return rows;
    }).then(function (rows) {
      if (!rows.length) return null;
      var r = rows[0];
      var nm = r.name || String(r.display_name || '').split(',')[0];
      return { name: nm, ll: [parseFloat(r.lat), parseFloat(r.lon)], full: r.display_name || '' };
    });
  }

  window.PlaceSearch = { search: search, geocode: geocode, cats: CATS };
})();
