// ==UserScript==
// @name         Nelli Search — галерея Шедеврума
// @namespace    nelli-tools
// @version      3.1.1
// @description  Read-only умный поиск по публикациям Шедеврума: слова + смысл (RU/EN). Только чтение.
// @match        https://shedevrum.ai/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  if (window.__NELLI_SEARCH_V311__) return;
  window.__NELLI_SEARCH_V311__ = true;
  document.getElementById('nelli-search-panel')?.remove();
  document.getElementById('nelli-search-launch')?.remove();

  // ===== ENGINE START ==========================================================
  // Движок поиска: нормализация, стеммер (рус/англ), индекс BM25, нечёткий поиск,
  // операторы ("точная фраза", -исключить) и словарь синонимов.

  const GROUPS = [
    ['аниме', 'анимэ', 'anime'],
    ['манга', 'manga'],
    ['новый год', 'новогодний', 'новогодняя', 'новогоднее', 'новыйгод', 'new year', 'newyear'],
    ['рождество', 'christmas', 'xmas'],
    ['день рождения', 'деньрождения', 'birthday'],
    ['хэллоуин', 'хеллоуин', 'halloween'],
    ['кошка', 'кот', 'котик', 'котенок', 'cat', 'kitten'],
    ['собака', 'пес', 'щенок', 'dog', 'puppy'],
    ['дракон', 'dragon'],
    ['цветы', 'цветок', 'flower', 'flowers']
  ];

  const norm = v => String(v ?? '').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
  const tokenize = s => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const compactOf = s => s.replace(/[^\p{L}\p{N}]+/gu, '');

  const VOW = 'аеиоуыэюя';
  const alt = a => a.slice().sort((x, y) => y.length - x.length).join('|');
  const RE = {
    pg: new RegExp(`(?:(?<=[ая])(?:${alt(['в', 'вши', 'вшись'])})|${alt(['ив', 'ивши', 'ившись', 'ыв', 'ывши', 'ывшись'])})$`),
    refl: /(?:ся|сь)$/,
    adj: new RegExp(`(?:(?:(?<=[ая])(?:${alt(['ем', 'нн', 'вш', 'ющ', 'щ'])})|${alt(['ивш', 'ывш', 'ующ'])}))?(?:${alt(['ее', 'ие', 'ые', 'ое', 'ими', 'ыми', 'ей', 'ий', 'ый', 'ой', 'ем', 'им', 'ым', 'ом', 'его', 'ого', 'ему', 'ому', 'их', 'ых', 'ую', 'юю', 'ая', 'яя', 'ою', 'ею'])})$`),
    verb: new RegExp(`(?:(?<=[ая])(?:${alt(['ла', 'на', 'ете', 'йте', 'ли', 'й', 'л', 'ем', 'н', 'ло', 'но', 'ет', 'ют', 'ны', 'ть', 'ешь', 'нно'])})|${alt(['ила', 'ыла', 'ена', 'ейте', 'уйте', 'ите', 'или', 'ыли', 'ей', 'уй', 'ил', 'ыл', 'им', 'ым', 'ен', 'ило', 'ыло', 'ено', 'ят', 'ует', 'уют', 'ит', 'ыт', 'ены', 'ить', 'ыть', 'ишь', 'ую', 'ю'])})$`),
    noun: new RegExp(`(?:${alt(['а', 'ев', 'ов', 'ие', 'ье', 'е', 'иями', 'ями', 'ами', 'еи', 'ии', 'и', 'ией', 'ей', 'ой', 'ий', 'й', 'иям', 'ям', 'ием', 'ем', 'ам', 'ом', 'о', 'у', 'ах', 'иях', 'ях', 'ы', 'ь', 'ию', 'ью', 'ю', 'ия', 'ья', 'я'])})$`),
    deriv: /ость?$/,
    super: /ейше?$/
  };

  function ruStem(word) {
    let rvIdx = -1;
    for (let i = 0; i < word.length; i++) {
      if (VOW.includes(word[i])) { rvIdx = i + 1; break; }
    }
    if (rvIdx < 0) return word;
    const region = w => {
      for (let i = 1; i < w.length; i++) {
        if (!VOW.includes(w[i]) && VOW.includes(w[i - 1])) return i + 1;
      }
      return w.length;
    };
    const r1 = region(word);
    const r2 = r1 + region(word.slice(r1));
    const start = word.slice(0, rvIdx);
    let rv = word.slice(rvIdx);
    const rm = re => {
      const m = rv.match(re);
      if (m) { rv = rv.slice(0, m.index); return true; }
      return false;
    };
    if (!rm(RE.pg)) {
      rm(RE.refl);
      if (!rm(RE.adj)) {
        if (!rm(RE.verb)) rm(RE.noun);
      }
    }
    if (rv.endsWith('и')) rv = rv.slice(0, -1);
    {
      const m = rv.match(RE.deriv);
      if (m && rvIdx + m.index >= r2) rv = rv.slice(0, m.index);
    }
    if (rv.endsWith('нн')) rv = rv.slice(0, -1);
    else if (rm(RE.super)) {
      if (rv.endsWith('нн')) rv = rv.slice(0, -1);
    } else if (rv.endsWith('ь')) rv = rv.slice(0, -1);
    return start + rv;
  }

  function enStem(w) {
    if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
    if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
    if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
    if (w.length > 4 && /(ch|sh|x|s|z)es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
    return w;
  }

  const stemCache = new Map();
  function stemWord(w) {
    let s = stemCache.get(w);
    if (s !== undefined) return s;
    s = /[а-я]/.test(w) ? ruStem(w) : /^[a-z]+$/.test(w) ? enStem(w) : w;
    stemCache.set(w, s);
    return s;
  }

  function dl(a, b, max) {
    const n = a.length, m = b.length;
    if (Math.abs(n - m) > max) return max + 1;
    const d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = 0; i <= n; i++) d[i][0] = i;
    for (let j = 0; j <= m; j++) d[0][j] = j;
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        const c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
      }
    }
    return d[n][m];
  }

  const NGROUPS = GROUPS.map(g => g.map(norm));
  const GROUP_MAP = new Map();
  NGROUPS.forEach((g, gi) => g.forEach(mbr => {
    if (!GROUP_MAP.has(mbr)) GROUP_MAP.set(mbr, []);
    GROUP_MAP.get(mbr).push(gi);
  }));

  const makeAlt = (member, w, main = false) => {
    const words = member.split(' ').filter(Boolean);
    if (words.length === 1) return { t: 'term', s: stemWord(words[0]), r: words[0], w, main };
    return { t: 'phrase', text: member, compact: compactOf(member), w };
  };

  function parseQuery(q) {
    const items = [];
    const re = /(-?)"([^"]+)"|(-?)(\S+)/g;
    let m;
    while ((m = re.exec(q)) !== null) {
      if (m[2] !== undefined) {
        const t = norm(m[2]);
        if (t) items.push({ neg: !!m[1], phrase: t });
      } else {
        for (const part of norm(m[4]).split(/[^\p{L}\p{N}]+/u)) {
          if (part.length > 1 || /\d/.test(part)) items.push({ neg: !!m[3], word: part });
        }
      }
    }
    const clauses = [];
    const posWords = items.filter(i => i.word && !i.neg).map(i => i.word);
    const onlyWords = items.every(i => i.word && !i.neg);
    const key = posWords.join(' ');
    let joined = '';
    if (onlyWords && posWords.length > 1 && GROUP_MAP.has(key)) {
      const alts = [];
      for (const gi of GROUP_MAP.get(key)) {
        for (const mbr of NGROUPS[gi]) alts.push(makeAlt(mbr, mbr === key ? 1 : 0.9));
      }
      clauses.push({ neg: false, alts });
      return { clauses, joined: compactOf(key).length >= 6 ? compactOf(key) : '', exact: false, plain: key };
    }
    for (const it of items) {
      if (it.phrase) {
        clauses.push({ neg: it.neg, alts: [makeAlt(it.phrase, 1)] });
        continue;
      }
      const alts = [makeAlt(it.word, 1, true)];
      for (const gi of (GROUP_MAP.get(it.word) || [])) {
        for (const mbr of NGROUPS[gi]) if (mbr !== it.word) alts.push(makeAlt(mbr, 0.9));
      }
      clauses.push({ neg: it.neg, alts });
    }
    if (onlyWords && posWords.length > 1 && compactOf(key).length >= 6) joined = compactOf(key);
    return { clauses, joined, exact: items.some(i => i.phrase && !i.neg), plain: posWords.join(' ') };
  }

  function buildIndex(posts, ver) {
    const inv = new Map();
    const docs = [];
    let total = 0;
    posts.forEach((p, i) => {
      const stems = p.tokens.map(stemWord);
      const tf = new Map();
      for (const s of stems) tf.set(s, (tf.get(s) || 0) + 1);
      const len = stems.length || 1;
      docs.push({ stems, len });
      total += len;
      for (const [s, c] of tf) {
        let a = inv.get(s);
        if (!a) { a = []; inv.set(s, a); }
        a.push([i, c]);
      }
    });
    return { ver, N: posts.length, avg: total / Math.max(1, posts.length), docs, inv, vocab: [...inv.keys()], cache: new Map(), posts };
  }

  function expand(ix, stem, raw, main) {
    const key = stem + '|' + raw + '|' + (main ? 'm' : '');
    let out = ix.cache.get(key);
    if (out) return out;
    out = [];
    const seen = new Set();
    const add = (v, w) => {
      if (!seen.has(v)) { seen.add(v); out.push([v, w]); }
    };
    if (ix.inv.has(stem)) add(stem, 1);
    if (main && stem.length >= 5) {
      for (const v of ix.vocab) if (v.startsWith(stem)) add(v, 0.8);
    }
    if (main && raw.length >= 4) {
      for (const v of ix.vocab) if (v.startsWith(raw)) add(v, 0.8);
    }
    if (main && stem.length >= 5) {
      const maxd = stem.length >= 9 ? 2 : 1;
      for (const v of ix.vocab) {
        if (seen.has(v) || Math.abs(v.length - stem.length) > maxd) continue;
        const d = dl(stem, v, maxd);
        if (d <= maxd) add(v, d === 1 ? 0.6 : 0.45);
      }
    }
    ix.cache.set(key, out);
    return out;
  }

  const K1 = 1.2, B = 0.75;
  function runQuery(ix, q) {
    const parsed = parseQuery(q);
    const hitStems = new Set(), hitPhr = [];
    const maps = parsed.clauses.map(c => {
      const m = new Map();
      for (const a of c.alts) {
        if (a.t === 'term') {
          for (const [vs, w] of expand(ix, a.s, a.r, a.main)) {
            if (!c.neg) hitStems.add(vs);
            const post = ix.inv.get(vs);
            const idf = Math.log(1 + (ix.N - post.length + 0.5) / (post.length + 0.5));
            for (const [i, tf] of post) {
              const d = ix.docs[i];
              const s = a.w * w * idf * tf * (K1 + 1) / (tf + K1 * (1 - B + B * d.len / ix.avg));
              if (s > (m.get(i) || 0)) m.set(i, s);
            }
          }
        } else {
          if (!c.neg) hitPhr.push(a.text);
          for (let i = 0; i < ix.N; i++) {
            const p = ix.posts[i];
            if (p.hay.includes(a.text) || (a.compact.length >= 6 && p.compact.includes(a.compact))) {
              const s = a.w * 3;
              if (s > (m.get(i) || 0)) m.set(i, s);
            }
          }
        }
      }
      return m;
    });
    const pos = maps.filter((_, k) => !parsed.clauses[k].neg);
    const result = new Map();
    if (pos.length) {
      const [first, ...rest] = pos;
      for (const [i, s] of first) {
        let tot = s, ok = true;
        for (const r of rest) {
          const v = r.get(i);
          if (!v) { ok = false; break; }
          tot += v;
        }
        if (ok) result.set(i, tot);
      }
      if (parsed.joined) {
        hitPhr.push(parsed.joined);
        for (let i = 0; i < ix.N; i++) {
          if (ix.posts[i].compact.includes(parsed.joined)) {
            result.set(i, (result.get(i) || 0) + 3);
          }
        }
      }
    } else {
      for (let i = 0; i < ix.N; i++) result.set(i, 0);
    }
    const negSet = new Set();
    maps.forEach((m, k) => {
      if (parsed.clauses[k].neg) {
        for (const i of m.keys()) { result.delete(i); negSet.add(i); }
      }
    });
    return { list: [...result].map(([i, score]) => ({ i, score })), stems: hitStems, phr: hitPhr, neg: negSet, exact: parsed.exact, plain: parsed.plain };
  }

  function semRank(qv, items, minCos, win, max) {
    const arr = [];
    for (const { i, v } of items) {
      if (!v || v.length !== qv.length) continue;
      let d = 0;
      for (let k = 0; k < qv.length; k++) d += qv[k] * v[k];
      arr.push({ i, cos: d });
    }
    arr.sort((a, b) => b.cos - a.cos);
    if (!arr.length) return [];
    const top = arr[0].cos;
    return arr.filter(x => x.cos >= Math.max(minCos, top - win)).slice(0, max);
  }

  function fuse(lex, sem, neg) {
    const out = new Map();
    const lexSorted = lex.slice().sort((a, b) => b.score - a.score);
    lexSorted.forEach((x, r) => out.set(x.i, { i: x.i, score: 1 / (60 + r), src: 'lex' }));
    sem.forEach((x, r) => {
      if (neg && neg.has(x.i)) return;
      const add = 1 / (60 + r);
      const cur = out.get(x.i);
      if (cur) { cur.score += add; cur.src = 'both'; }
      else out.set(x.i, { i: x.i, score: add, src: 'sem' });
    });
    return [...out.values()];
  }

  // ===== ENGINE END ============================================================

  const css = `
  #nelli-search-launch{position:fixed;right:18px;bottom:20px;z-index:2147483000;border:0;border-radius:30px;padding:12px 17px;background:#f07828;color:#171717;font:700 14px system-ui;box-shadow:0 4px 18px #0008;cursor:pointer}
  #nelli-search-panel{position:fixed;z-index:2147483001;left:50%;top:50%;transform:translate(-50%,-50%);width:min(1180px,94vw);height:min(760px,88vh);background:#17171d;color:#eee;border:1px solid #393941;border-radius:15px;box-shadow:0 14px 55px #000b;display:none;flex-direction:column;overflow:hidden;font:14px/1.4 system-ui,Segoe UI,Arial}
  #nelli-search-panel *{box-sizing:border-box}#nelli-search-panel button,#nelli-search-panel input,#nelli-search-panel select{font:inherit}
  #nelli-search-panel .ns-head{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#222229;border-bottom:1px solid #393941;font-weight:700;font-size:16px;flex:none}
  #nelli-search-panel button{cursor:pointer;border:1px solid #484850;border-radius:8px;padding:8px 11px;background:#303039;color:#eee}
  #nelli-search-panel button:disabled{opacity:.45;cursor:default}#nelli-search-panel .ns-primary{background:#f07828;border-color:#f07828;color:#171717;font-weight:800}
  #nelli-search-panel .ns-controls{padding:9px 12px;display:grid;grid-template-columns:2fr 1.2fr 1fr 1fr .8fr .8fr;gap:7px;border-bottom:1px solid #393941;flex:none}
  #nelli-search-panel input,#nelli-search-panel select{min-width:0;width:100%;padding:9px;border:1px solid #484850;border-radius:8px;background:#25252d;color:#eee}
  #nelli-search-panel .ns-actions{display:flex;gap:7px;padding:9px 12px 6px;align-items:center;flex-wrap:wrap;flex:none}
  #nelli-search-panel .ns-status{padding:2px 12px 8px;color:#b7b7c0;font-size:12px;min-height:25px;flex:none}
  #nelli-search-panel .ns-results{padding:10px 12px;overflow:auto;display:grid;grid-template-columns:repeat(4,minmax(0,1fr)) !important;gap:8px;grid-auto-rows:max-content !important;align-content:start;flex:1;min-height:0}
  #nelli-search-panel .ns-card{border:1px solid #393941;border-radius:9px;overflow:hidden;background:#222229;color:#eee;text-decoration:none;display:block !important;min-width:0;align-self:start}
  #nelli-search-panel .ns-card .ns-tile{position:relative !important;display:block !important;box-sizing:border-box !important;width:100% !important;height:auto !important;min-height:0 !important;max-height:none !important;aspect-ratio:3 / 5 !important;overflow:hidden !important;background:#101015 !important}
  #nelli-search-panel .ns-card .ns-tile > img{all:unset !important;position:absolute !important;inset:0 !important;display:block !important;width:100% !important;height:100% !important;max-width:none !important;max-height:none !important;object-fit:cover !important;object-position:center !important;background:#101015 !important}
  #nelli-search-panel .ns-card .ns-noimage{width:100%;aspect-ratio:3/5;display:flex;align-items:center;justify-content:center;color:#888;font-size:12px;background:#101015}
  #nelli-search-panel .ns-meta{padding:7px;font-size:12px;overflow-wrap:anywhere}#nelli-search-panel .ns-muted{color:#a5a5ae;margin-top:3px}
  #nelli-search-panel .ns-empty{grid-column:1/-1;color:#aaa;padding:22px;text-align:center}
  @media(max-width:800px){#nelli-search-panel{width:96vw;height:92vh}#nelli-search-panel .ns-controls{grid-template-columns:1fr 1fr}#nelli-search-panel .ns-results{grid-template-columns:repeat(4,minmax(0,1fr)) !important}}
  `;

  const styleElement = Object.assign(document.createElement('style'), { textContent: css });
  if (document.head) document.head.appendChild(styleElement);

  const launch = Object.assign(document.createElement('button'), {
    id: 'nelli-search-launch',
    textContent: 'Nelli Search'
  });

  const panel = document.createElement('section');
  panel.id = 'nelli-search-panel';
  panel.innerHTML = `
    <div class="ns-head"><span>Nelli Search — галерея Шедеврума</span><button id="ns-close">Закрыть ✕</button></div>
    <div class="ns-controls">
      <input id="ns-query" placeholder='Слова, "точная фраза", -исключить'>
      <input id="ns-author" placeholder="Профили: @ник или @ник1 @ник2 (пусто — открытый профиль)">
      <select id="ns-kind"><option value="all">Все типы</option><option value="image">Картинки</option><option value="video">Видео</option><option value="picAnimation">Оживления</option><option value="clip">Клипы</option><option value="text">Тексты</option><option value="track">Музыка</option><option value="coloring">Раскраски</option><option value="remix">Ремиксы</option><option value="newYearToy">Игрушки</option><option value="album">Альбомы</option></select>
      <select id="ns-sort"><option value="rel">Сначала похожие</option><option value="date">Сначала новые</option></select>
      <select id="ns-year" disabled><option value="all">Любой год</option></select>
      <select id="ns-month" disabled><option value="all">Любой месяц</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${new Date(2000, i, 1).toLocaleString('ru', { month: 'long' })}</option>`).join('')}</select>
    </div>
    <div class="ns-actions">
      <button class="ns-primary" id="ns-find" disabled>НАЙТИ</button>
      <button id="ns-load">Загрузить публикации</button>
      <button id="ns-more" disabled>Ещё 100</button>
      <button id="ns-clear">Очистить результаты</button>
      <span style="flex:1"></span>
      <select id="ns-acc" style="width:auto;display:none" title="Показать только один из загруженных аккаунтов"><option value="all">Все аккаунты</option></select>
      <select id="ns-mode" style="width:auto"><option value="exact">Поиск: по словам</option><option value="smart">Поиск: по словам + смыслу</option></select>
      <select id="ns-sens" style="width:auto" title="Насколько строго отбирать совпадения по смыслу"><option value="strict">Смысл: строго</option><option value="mid" selected>Смысл: средне</option><option value="wide">Смысл: широко</option></select>
      <button id="ns-sem">Смысловой индекс</button>
      <button id="ns-cache" title="Удалить сохранённые векторы из браузера">Стереть кэш</button>
    </div>
    <div class="ns-status" id="ns-status">Nelli Search v3.1 · Открой профиль автора и нажми «Загрузить публикации».</div>
    <div class="ns-results" id="ns-results"><div class="ns-empty">Публикации появятся здесь.</div></div>`;

  document.body.append(launch, panel);

  const $ = id => panel.querySelector('#' + id);
  const state = {
    posts: [], next: '', nexts: {}, nicks: [], busy: false, nick: '', ver: 0, index: null,
    hit: { stems: new Set(), phr: [] },
    sem: { extractor: null, loading: false, running: false, stop: false, vecs: new Map(), dim: 0, qcache: new Map(), info: '' }
  };

  const labels = {
    image: 'Картинка', video: 'Видео', picAnimation: 'Оживление', clip: 'Клип',
    text: 'Текст', track: 'Музыка', coloring: 'Раскраска', remix: 'Ремикс',
    newYearToy: 'Игрушка', album: 'Альбом'
  };

  const status = t => { $('ns-status').textContent = t; };
  const pathNick = () => {
    const m = location.pathname.match(/^\/(?:[a-z]{2}\/)?@([^/]+)/i);
    return m ? decodeURIComponent(m[1]) : '';
  };
  const cleanNick = v => String(v || '').trim().replace(/^@/, '').replace(/^https?:\/\/shedevrum\.ai\/@?/i, '').replace(/[/?#].*$/, '').trim();
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const isUrlLike = s => /^(https?:)?\/\/\S+$/i.test(s) || /^\/[^\s]*$/.test(s) || /^data:/i.test(s);

  function collectText(o, out = [], depth = 0) {
    if (depth > 10 || o == null) return out;
    if (typeof o === 'string') {
      const s = o.trim();
      if (s && !isUrlLike(s)) out.push(s);
      return out;
    }
    if (Array.isArray(o)) {
      o.slice(0, 500).forEach(x => collectText(x, out, depth + 1));
      return out;
    }
    if (typeof o === 'object') {
      Object.entries(o).slice(0, 300).forEach(([k, v]) => {
        if (/^(avatar|avatarURL|id|postURL)$/i.test(k)) return;
        collectText(v, out, depth + 1);
      });
    }
    return out;
  }

  function record(p, feedNick) {
    if (!p || !p.id) return null;
    let raw = Number(p.createdAt || 0);
    if (raw > 1e12) raw /= 1000;
    const date = raw ? new Date(raw * 1000) : null;
    const validDate = date && !Number.isNaN(date.getTime()) ? date : null;
    const searchable = collectText(p).join(' ');
    const author = String(p.user?.nick || p.user?.name || feedNick || '');
    const hay = norm(searchable + ' ' + author);
    return {
      id: String(p.id),
      kind: String(p.kind || 'other'),
      author,
      account: String(feedNick || author),
      date: validDate,
      thumb: p.previewURL || (p.urls && p.urls.original) || p.url || '',
      link: p.postURL || ('https://shedevrum.ai/post/' + encodeURIComponent(p.id) + '/'),
      searchable,
      hay,
      tokens: tokenize(hay),
      compact: compactOf(hay)
    };
  }

  function updateYears() {
    const old = $('ns-year').value;
    const years = [...new Set(state.posts.map(p => p.date?.getFullYear()).filter(y => y && y > 2000 && y < 2100))].sort((a, b) => b - a);
    $('ns-year').innerHTML = '<option value="all">Любой год</option>' + years.map(y => `<option value="${y}">${y}</option>`).join('');
    if (years.includes(Number(old))) $('ns-year').value = old;
  }

  function enableFilters() {
    const has = state.posts.length > 0;
    $('ns-find').disabled = !has;
    $('ns-year').disabled = !has;
    $('ns-month').disabled = !has;
  }

  function kindStats() {
    const c = {};
    state.posts.forEach(p => { c[p.kind] = (c[p.kind] || 0) + 1; });
    return Object.entries(c).map(([k, n]) => `${labels[k] || k}: ${n}`).join(', ');
  }

  function snippet(p) {
    let at = -1;
    const stems = state.hit.stems;
    if (stems.size) {
      for (const t of p.tokens) {
        if (stems.has(stemWord(t))) { at = p.hay.indexOf(t); break; }
      }
    }
    if (at < 0) {
      for (const ph of state.hit.phr) {
        const i = p.hay.indexOf(ph);
        if (i >= 0) { at = i; break; }
      }
    }
    const from = Math.max(0, at < 0 ? 0 : at - 30);
    return (from ? '…' : '') + p.hay.slice(from, from + 110);
  }

  function render(list) {
    const root = $('ns-results');
    root.replaceChildren();
    if (!list.length) {
      const e = document.createElement('div');
      e.className = 'ns-empty';
      e.textContent = state.posts.length ? 'Совпадений нет. Измени запрос или фильтры.' : 'Публикации ещё не загружены.';
      root.append(e);
      return;
    }
    for (const { p, src } of list) {
      const a = document.createElement('a');
      a.className = 'ns-card';
      a.href = p.link;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      if (p.thumb) {
        const tile = document.createElement('div');
        tile.className = 'ns-tile';
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = p.thumb;
        img.alt = '';
        img.onerror = () => {
          tile.replaceChildren(Object.assign(document.createElement('div'), {
            textContent: 'Миниатюра недоступна',
            className: 'ns-noimage'
          }));
        };
        tile.append(img);
        a.append(tile);
      } else {
        const media = document.createElement('div');
        media.className = 'ns-noimage';
        media.textContent = 'Нет миниатюры';
        a.append(media);
      }
      const meta = document.createElement('div');
      meta.className = 'ns-meta';
      const title = document.createElement('div');
      title.textContent = (p.author ? '@' + p.author + ' · ' : '') + (labels[p.kind] || p.kind) + (src === 'sem' ? ' · ≈ по смыслу' : '');
      const date = document.createElement('div');
      date.className = 'ns-muted';
      date.textContent = p.date ? p.date.toLocaleDateString('ru') : 'Дата не указана';
      const excerpt = document.createElement('div');
      excerpt.className = 'ns-muted';
      excerpt.textContent = snippet(p);
      meta.append(title, date, excerpt);
      a.append(meta);
      root.append(a);
    }
  }

  // ---------- Смысловой поиск ----------
  const SEM_MODEL = 'Xenova/multilingual-e5-small';
  const TF_URLS = [
    'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1',
    'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3'
  ];
  const SENS = {
    strict: { min: 0.83, win: 0.04 },
    mid: { min: 0.79, win: 0.06 },
    wide: { min: 0.75, win: 0.09 }
  };
  const SEM_MAX = 60;
  const DB_NAME = 'nelli-search-v3', STORE = 'emb';

  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'k' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

  async function idbGetAll() {
    const db = await idb();
    return new Promise((res, rej) => {
      const q = db.transaction(STORE).objectStore(STORE).getAll();
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
  }

  async function idbPutMany(rows) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      rows.forEach(r => tx.objectStore(STORE).put(r));
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  }

  async function idbClear() {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  }

  const hashStr = t => {
    let h = 5381;
    for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
    return String(h);
  };
  const embText = p => p.searchable.replace(/\s+/g, ' ').trim().slice(0, 500);
  const tick = () => new Promise(r => setTimeout(r, 0));

  async function loadModel() {
    if (state.sem.extractor) return state.sem.extractor;
    let mod = null, lastErr = null;
    for (const url of TF_URLS) {
      try { status('Загружаю библиотеку для смыслового поиска…'); mod = await import(url); break; }
      catch (e) { lastErr = e; }
    }
    if (!mod) throw new Error('не удалось загрузить библиотеку (' + (lastErr && lastErr.message || lastErr) + '). Скорее всего, Шедеврум блокирует загрузку скриптов с CDN');
    const { pipeline, env } = mod;
    env.allowLocalModels = false;
    try { env.backends.onnx.wasm.numThreads = 1; } catch (_) {}
    state.sem.extractor = await pipeline('feature-extraction', SEM_MODEL, {
      dtype: 'q8',
      progress_callback: p => {
        if (p.status === 'progress' && p.file) {
          status(`Скачиваю модель (один раз, потом из кеша браузера): ${Math.round(p.progress || 0)}% — ${p.file.split('/').pop()}`);
        }
      }
    });
    return state.sem.extractor;
  }

  async function embedBatch(texts) {
    const out = await state.sem.extractor(texts, { pooling: 'mean', normalize: true });
    const dim = out.dims[out.dims.length - 1];
    const rows = [];
    for (let i = 0; i < texts.length; i++) {
      rows.push(Float32Array.from(out.data.slice(i * dim, (i + 1) * dim)));
    }
    state.sem.dim = dim;
    return rows;
  }

  async function embedQuery(text) {
    const key = text;
    if (state.sem.qcache.has(key)) return state.sem.qcache.get(key);
    const [v] = await embedBatch(['query: ' + text]);
    state.sem.qcache.set(key, v);
    return v;
  }

  const semReady = () => state.sem.extractor && state.sem.vecs.size > 0;

  async function buildSemantic() {
    const sem = state.sem;
    if (sem.running) {
      sem.stop = true;
      $('ns-sem').textContent = 'Останавливаю…';
      return;
    }
    if (!state.posts.length) {
      status('Сначала загрузи публикации, потом строй смысловой индекс.');
      return;
    }
    sem.running = true;
    sem.stop = false;
    $('ns-sem').textContent = 'Стоп';
    try {
      await loadModel();
      try {
        for (const r of await idbGetAll()) {
          if (r.k.startsWith(SEM_MODEL + ':')) sem.vecs.set(r.k.slice(SEM_MODEL.length + 1), { h: r.h, v: r.v });
        }
      } catch (_) {}
      const todo = state.posts.filter(p => {
        const c = sem.vecs.get(p.id);
        return !c || c.h !== hashStr(embText(p));
      });
      const total = state.posts.length;
      let done = total - todo.length;
      status(`Смысловой индекс: готово ${done} из ${total}${todo.length ? ', считаю остальные…' : ' (всё из кеша)'}`);
      for (let i = 0; i < todo.length; i += 8) {
        if (sem.stop) break;
        const chunk = todo.slice(i, i + 8);
        const vs = await embedBatch(chunk.map(p => 'passage: ' + embText(p)));
        const rows = chunk.map((p, k) => {
          const rec = { h: hashStr(embText(p)), v: vs[k] };
          sem.vecs.set(p.id, rec);
          return { k: SEM_MODEL + ':' + p.id, h: rec.h, v: rec.v };
        });
        try { await idbPutMany(rows); } catch (_) {}
        done += chunk.length;
        if ((i / 8) % 4 === 0) {
          status(`Смысловой индекс: ${done} из ${total}… (можно искать уже сейчас)`);
          await tick();
        }
      }
      try { localStorage.setItem('nelli-search-sem', '1'); } catch (_) {}
      $('ns-mode').value = 'smart';
      status(sem.stop ? `Остановлено: готово ${done} из ${total}.` : `Смысловой индекс готов: ${done} из ${total}. Включён режим «по словам + смыслу».`);
      sem.stop = false;
      await search();
    } catch (e) {
      status('Смысловой поиск недоступен: ' + (e && e.message ? e.message : e) + '. Поиск по словам работает как обычно.');
    } finally {
      sem.running = false;
      $('ns-sem').textContent = 'Смысловой индекс';
    }
  }

  function maybeAutoSemantic() {
    let on = false;
    try { on = localStorage.getItem('nelli-search-sem') === '1'; } catch (_) {}
    if (on && !state.sem.running) buildSemantic();
  }

  function ensureIndex() {
    if (!state.index || state.index.ver !== state.ver) state.index = buildIndex(state.posts, state.ver);
    return state.index;
  }

  let searchSeq = 0;
  async function search() {
    const my = ++searchSeq;
    const q = $('ns-query').value;
    const hasQuery = norm(q).length > 0;
    const acc = $('ns-acc').value;
    const kind = $('ns-kind').value, year = $('ns-year').value, month = $('ns-month').value, sort = $('ns-sort').value;
    const smart = $('ns-mode').value === 'smart';
    let semNote = '';
    let entries;
    if (hasQuery && state.posts.length) {
      const r = runQuery(ensureIndex(), q);
      state.hit = { stems: r.stems, phr: r.phr };
      entries = r.list.map(x => ({ ...x, src: 'lex' }));
      if (smart) {
        if (!semReady()) semNote = ' Смысловой индекс ещё не построен — нажми «Смысловой индекс».';
        else if (r.exact) semNote = ' (точная фраза в кавычках — ищу только по словам)';
        else if (r.plain) {
          try {
            const qv = await embedQuery(r.plain);
            if (my !== searchSeq) return;
            const items = state.posts.map((p, i) => {
              const c = state.sem.vecs.get(p.id);
              return c ? { i, v: c.v } : null;
            }).filter(Boolean);
            const sens = SENS[$('ns-sens').value] || SENS.mid;
            const sem = semRank(qv, items, sens.min, sens.win, SEM_MAX);
            const fused = fuse(r.list, sem, r.neg);
            entries = fused;
            semNote = sem.length ? ` Смысловых совпадений: ${sem.length} (лучшее сходство ${sem[0].cos.toFixed(2)}).` : ' По смыслу ничего не нашлось.';
          } catch (e) {
            semNote = ' Смысловой поиск не сработал: ' + (e && e.message ? e.message : e);
          }
        }
      }
    } else {
      state.hit = { stems: new Set(), phr: [] };
      entries = state.posts.map((_, i) => ({ i, score: 0, src: 'lex' }));
    }
    if (my !== searchSeq) return;
    const list = entries.filter(({ i }) => {
      const p = state.posts[i];
      return (acc === 'all' || norm(p.account) === acc) &&
        (kind === 'all' || p.kind === kind) &&
        (year === 'all' || p.date?.getFullYear() === Number(year)) &&
        (month === 'all' || (p.date && p.date.getMonth() + 1 === Number(month)));
    });
    const byDate = (a, b) => (state.posts[b.i].date?.getTime() || 0) - (state.posts[a.i].date?.getTime() || 0);
    if (hasQuery && sort === 'rel') list.sort((a, b) => (b.score - a.score) || byDate(a, b));
    else list.sort(byDate);
    render(list.map(x => ({ p: state.posts[x.i], src: x.src })));
    const flt = [year !== 'all' ? 'год ' + year : '', month !== 'all' ? 'месяц ' + month : ''].filter(Boolean).join(', ');
    const nodate = state.posts.filter(p => !p.date).length;
    if (state.sem.running) return;
    status(`Показано ${list.length} из ${state.posts.length} публикаций @${state.nick || '—'}${flt ? ' (фильтр: ' + flt + ')' : ''}. ${kindStats()}${nodate && flt ? `. Без даты (скрыты фильтром): ${nodate}` : ''}.${semNote}`);
  }

  const parseNicks = v => [...new Set(String(v || '').split(/[\s,;]+/).map(cleanNick).filter(Boolean))];

  function updateAccounts() {
    const sel = $('ns-acc');
    const old = sel.value;
    const counts = new Map();
    state.posts.forEach(p => counts.set(p.account, (counts.get(p.account) || 0) + 1));
    const opts = [Object.assign(document.createElement('option'), {
      value: 'all',
      textContent: `Все аккаунты (${state.posts.length})`
    })];
    for (const [a, n] of counts) {
      opts.push(Object.assign(document.createElement('option'), {
        value: norm(a),
        textContent: `@${a} (${n})`
      }));
    }
    sel.replaceChildren(...opts);
    sel.value = [...counts.keys()].map(norm).includes(old) ? old : 'all';
    sel.style.display = counts.size > 1 ? '' : 'none';
  }

  async function resolveNicks() {
    let nicks = parseNicks($('ns-author').value);
    if (!nicks.length && cleanNick(pathNick())) nicks = [cleanNick(pathNick())];
    if (!nicks.length) {
      try {
        const r = await fetch('/api/v1/user', { credentials: 'include' });
        if (r.ok) {
          const me = await r.json();
          const n = cleanNick(me.nick || (me.user && me.user.nick) || '');
          if (n) nicks = [n];
        }
      } catch (_) {}
    }
    return nicks;
  }

  async function fetchPage(nick, next) {
    const url = '/api/v1/users/@' + encodeURIComponent(nick) + '/feed?content=combined&amount=100&appPlatform=web' + (next ? '&startFrom=' + encodeURIComponent(next) : '');
    let response, tries = 0;
    while (true) {
      response = await fetch(url, { credentials: 'include' });
      if (response.ok) break;
      if (response.status === 404) throw new Error('профиль не найден (HTTP 404)');
      if (++tries >= 4) throw new Error('сайт ответил HTTP ' + response.status);
      status(`Ответ сервера ${response.status} для @${nick}; повтор ${tries}/3…`);
      await sleep(2000 * tries);
    }
    const data = await response.json();
    if (!data || !Array.isArray(data.posts)) throw new Error('неожиданный формат ответа API: ' + Object.keys(data || {}).join(', '));
    return data;
  }

  const anyNext = () => Object.values(state.nexts).some(Boolean);

  async function load(reset = true) {
    if (state.busy) return;
    let nicks;
    if (reset) {
      nicks = await resolveNicks();
      if (!nicks.length) {
        status('Не найден профиль. Открой профиль или введи @ник (можно несколько через пробел).');
        return;
      }
      state.posts = [];
      state.nexts = {};
      state.nicks = nicks;
      state.nick = nicks.map(n => '@' + n).join(', ').replace(/^@/, '');
      state.ver++;
      $('ns-results').replaceChildren();
    } else {
      nicks = state.nicks.filter(n => state.nexts[n]);
    }
    state.busy = true;
    $('ns-load').disabled = true;
    $('ns-more').disabled = true;
    const maxPages = reset ? 2000 : 1;
    const failed = [];
    let totalAdded = 0;
    try {
      for (const nick of nicks) {
        let next = reset ? '' : (state.nexts[nick] || ''), pages = 0;
        try {
          do {
            status(`Загружаю @${nick}: страница ${pages + 1}, получено ${state.posts.length}…`);
            const data = await fetchPage(nick, next);
            const seen = new Set(state.posts.map(p => p.id));
            let pageAdded = 0;
            for (const raw of data.posts) {
              if (!raw || !raw.id || seen.has(String(raw.id))) continue;
              seen.add(String(raw.id));
              const p = record(raw, nick);
              if (!p) continue;
              state.posts.push(p);
              pageAdded++;
              totalAdded++;
            }
            state.ver++;
            next = data.next || '';
            state.nexts[nick] = next;
            pages++;
            updateYears();
            updateAccounts();
            search();
            enableFilters();
            status(`@${nick}: страница ${pages}; новых ${pageAdded}; всего ${state.posts.length}.`);
            await sleep(300);
          } while (next && pages < maxPages);
        } catch (e) {
          failed.push(`@${nick}: ${e.message}`);
        }
      }
      enableFilters();
      await search();
      const more = anyNext();
      status(`Готово: ${state.nick ? '@' + state.nick : ''}. Загружено ${state.posts.length} (${totalAdded} новых). ${kindStats()}. ${more ? 'Есть следующие страницы — «Ещё 100».' : 'Других страниц API не вернул.'}${failed.length ? ' Ошибки: ' + failed.join('; ') + '.' : ''}`);
      maybeAutoSemantic();
    } finally {
      state.busy = false;
      $('ns-load').disabled = false;
      $('ns-more').disabled = !anyNext();
      enableFilters();
    }
  }

  function clear() {
    state.posts = [];
    state.next = '';
    state.nexts = {};
    state.nicks = [];
    state.nick = '';
    state.ver++;
    state.index = null;
    $('ns-acc').style.display = 'none';
    $('ns-query').value = '';
    $('ns-author').value = '';
    $('ns-kind').value = 'all';
    $('ns-year').innerHTML = '<option value="all">Любой год</option>';
    $('ns-year').disabled = true;
    $('ns-month').value = 'all';
    $('ns-month').disabled = true;
    $('ns-find').disabled = true;
    $('ns-more').disabled = true;
    render([]);
    status('Результаты очищены из оперативной памяти.');
  }

  launch.addEventListener('click', () => { panel.style.display = 'flex'; });
  $('ns-close').addEventListener('click', () => { panel.style.display = 'none'; });
  $('ns-load').addEventListener('click', () => load(true));
  $('ns-more').addEventListener('click', () => load(false));
  $('ns-find').addEventListener('click', search);
  $('ns-clear').addEventListener('click', clear);
  $('ns-sem').addEventListener('click', buildSemantic);
  $('ns-cache').addEventListener('click', async () => {
    try { await idbClear(); } catch (_) {}
    state.sem.vecs.clear();
    state.sem.qcache.clear();
    try { localStorage.removeItem('nelli-search-sem'); } catch (_) {}
    $('ns-mode').value = 'exact';
    status('Сохранённые смысловые вектора удалены из браузера. Модель осталась в кеше браузера.');
    search();
  });

  ['ns-kind', 'ns-sort', 'ns-year', 'ns-month', 'ns-mode', 'ns-sens', 'ns-acc'].forEach(id => {
    $(id).addEventListener('change', search);
    $(id).addEventListener('input', search);
  });
  $('ns-query').addEventListener('keydown', e => {
    if (e.key === 'Enter') search();
  });
  $('ns-author').addEventListener('keydown', e => {
    if (e.key === 'Enter') load(true);
  });

  // Восстановление интерфейса после SPA-перерисовки Шедеврума.
  // Поисковый движок и загруженные данные не пересоздаются.
  function ensureMounted() {
    if (!document.head) return;
    if (!styleElement.isConnected) document.head.appendChild(styleElement);
    if (!document.body) return;
    if (!launch.isConnected) document.body.appendChild(launch);
    if (!panel.isConnected) document.body.appendChild(panel);
  }

  ensureMounted();

  const mountObserver = new MutationObserver(ensureMounted);
  if (document.documentElement) {
    mountObserver.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  window.addEventListener('pagehide', () => {
    state.posts.length = 0;
    mountObserver.disconnect();
  }, { once: true });
})();
