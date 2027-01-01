
// ==UserScript==
// @name         Nelli Search — галерея Шедеврума
// @namespace    nelli-tools
// @version      1.5.3
// @updateURL    https://raw.githubusercontent.com/martik7887-sys/NELLI-UPDATES/main/Nelli-Search.user.js
// @downloadURL  https://raw.githubusercontent.com/martik7887-sys/NELLI-UPDATES/main/Nelli-Search.user.js
// @description  Галерея, поиск и фильтры публикаций Шедеврума.
// @match        https://shedevrum.ai/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  // Не запускаем второй экземпляр, но восстанавливаем удалённые элементы.
  if (window.__NELLI_SEARCH_V153__) {
    window.__NELLI_SEARCH_V153__.ensure();
    return;
  }

  document.getElementById('nelli-search-panel')?.remove();
  document.getElementById('nelli-search-launch')?.remove();
  document.getElementById('nelli-search-style')?.remove();

  const css = `
  #nelli-search-launch {
    position:fixed;right:18px;bottom:20px;z-index:2147483000;
    border:0;border-radius:30px;padding:12px 17px;
    background:#f07828;color:#171717;font:700 14px system-ui;
    box-shadow:0 4px 18px #0008;cursor:pointer
  }
  #nelli-search-panel {
    position:fixed;z-index:2147483001;left:50%;top:50%;
    transform:translate(-50%,-50%);width:min(1180px,94vw);
    height:min(760px,88vh);background:#17171d;color:#eee;
    border:1px solid #393941;border-radius:15px;
    box-shadow:0 14px 55px #000b;display:none;
    flex-direction:column;overflow:hidden;
    font:14px/1.4 system-ui,Segoe UI,Arial
  }
  #nelli-search-panel *{box-sizing:border-box}
  #nelli-search-panel button,#nelli-search-panel input,
  #nelli-search-panel select{font:inherit}
  #nelli-search-panel .ns-head {
    display:flex;align-items:center;justify-content:space-between;
    padding:10px 14px;background:#222229;
    border-bottom:1px solid #393941;font-weight:700;
    font-size:16px;flex:none
  }
  #nelli-search-panel button {
    cursor:pointer;border:1px solid #484850;
    border-radius:8px;padding:8px 11px;
    background:#303039;color:#eee
  }
  #nelli-search-panel button:disabled{opacity:.45;cursor:default}
  #nelli-search-panel .ns-primary {
    background:#f07828;border-color:#f07828;
    color:#171717;font-weight:800
  }
  #nelli-search-panel .ns-controls {
    padding:9px 12px;display:grid;
    grid-template-columns:2fr 1.2fr 1fr .8fr .8fr;
    gap:7px;border-bottom:1px solid #393941;flex:none
  }
  #nelli-search-panel input,#nelli-search-panel select {
    min-width:0;width:100%;padding:9px;
    border:1px solid #484850;border-radius:8px;
    background:#25252d;color:#eee
  }
  #nelli-search-panel .ns-actions {
    display:flex;gap:7px;padding:9px 12px 6px;
    align-items:center;flex-wrap:wrap;flex:none
  }
  #nelli-search-panel .ns-status {
    padding:2px 12px 8px;color:#b7b7c0;
    font-size:12px;min-height:25px;flex:none
  }
  #nelli-search-panel .ns-results {
    padding:10px 12px;overflow:auto;
    display:grid;grid-template-columns:repeat(4,minmax(0,1fr)) !important;
    gap:8px;grid-auto-rows:max-content !important;
    align-content:start;flex:1;min-height:0
  }
  #nelli-search-panel .ns-card {
    border:1px solid #393941;border-radius:9px;
    overflow:hidden;background:#222229;color:#eee;
    text-decoration:none;display:block !important;
    min-width:0;align-self:start
  }
  #nelli-search-panel .ns-card .ns-tile {
    position:relative !important;display:block !important;
    box-sizing:border-box !important;width:100% !important;
    height:auto !important;min-height:0 !important;
    max-height:none !important;aspect-ratio:3 / 5 !important;
    overflow:hidden !important;background:#101015 !important
  }
  #nelli-search-panel .ns-card .ns-tile > img {
    all:unset !important;position:absolute !important;
    inset:0 !important;display:block !important;
    width:100% !important;height:100% !important;
    max-width:none !important;max-height:none !important;
    object-fit:cover !important;object-position:center !important;
    background:#101015 !important
  }
  #nelli-search-panel .ns-card .ns-noimage {
    width:100%;aspect-ratio:3/5;display:flex;
    align-items:center;justify-content:center;
    color:#888;font-size:12px;background:#101015
  }
  #nelli-search-panel .ns-meta {
    padding:7px;font-size:12px;overflow-wrap:anywhere
  }
  #nelli-search-panel .ns-muted{color:#a5a5ae;margin-top:3px}
  #nelli-search-panel .ns-empty {
    grid-column:1/-1;color:#aaa;padding:22px;text-align:center
  }
  @media(max-width:800px) {
    #nelli-search-panel{width:96vw;height:92vh}
    #nelli-search-panel .ns-controls{grid-template-columns:1fr 1fr}
    #nelli-search-panel .ns-results {
      grid-template-columns:repeat(4,minmax(0,1fr)) !important
    }
  }`;

  const styleElement = Object.assign(document.createElement('style'), {
    id: 'nelli-search-style',
    textContent: css
  });

  const launch = Object.assign(document.createElement('button'), {
    id: 'nelli-search-launch',
    textContent: 'Nelli Search'
  });

  const panel = document.createElement('section');
  panel.id = 'nelli-search-panel';

  panel.innerHTML = `
    <div class="ns-head">
      <span>Nelli Search — галерея Шедеврума</span>
      <button id="ns-close">Закрыть ✕</button>
    </div>
    <div class="ns-controls">
      <input id="ns-query" placeholder="Поиск по описанию / промпту">
      <input id="ns-author" placeholder="Ник автора, например @nelli555">
      <select id="ns-kind">
        <option value="all">Все типы</option>
        <option value="image">Картинки</option>
        <option value="video">Видео</option>
        <option value="picAnimation">Оживления</option>
        <option value="clip">Клипы</option>
        <option value="text">Тексты</option>
        <option value="track">Музыка</option>
        <option value="coloring">Раскраски</option>
        <option value="remix">Ремиксы</option>
        <option value="newYearToy">Игрушки</option>
      </select>
      <select id="ns-year" disabled>
        <option value="all">Любой год</option>
      </select>
      <select id="ns-month" disabled>
        <option value="all">Любой месяц</option>
        ${Array.from({length:12},(_,i)=>
          `<option value="${i+1}">${new Date(2000,i,1).toLocaleString('ru',{month:'long'})}</option>`
        ).join('')}
      </select>
    </div>
    <div class="ns-actions">
      <button class="ns-primary" id="ns-find" disabled>НАЙТИ</button>
      <button id="ns-load">Загрузить публикации</button>
      <button id="ns-more" disabled>Ещё 100</button>
      <button id="ns-clear">Очистить результаты</button>
    </div>
    <div class="ns-status" id="ns-status">
      Nelli Search v1.5.3 · Открой профиль автора и нажми «Загрузить публикации».
    </div>
    <div class="ns-results" id="ns-results">
      <div class="ns-empty">Публикации появятся здесь.</div>
    </div>`;

  const $ = id => panel.querySelector('#' + id);
  const state = {posts:[],next:'',busy:false,nick:''};

  const labels = {
    image:'Картинка',video:'Видео',picAnimation:'Оживление',
    clip:'Клип',text:'Текст',track:'Музыка',
    coloring:'Раскраска',remix:'Ремикс',
    newYearToy:'Игрушка',album:'Альбом'
  };

  const norm = v => String(v ?? '')
    .normalize('NFKC').toLocaleLowerCase('ru')
    .replace(/ё/g,'е')
    .replace(/[\u200B-\u200D\uFEFF]/g,'')
    .replace(/\s+/g,' ').trim();

  const status = t => $('ns-status').textContent = t;
  const pathNick = () => {
    const m = location.pathname.match(/^\/(?:[a-z]{2}\/)?@([^/]+)/i);
    return m ? decodeURIComponent(m[1]) : '';
  };

  const cleanNick = v => String(v || '').trim()
    .replace(/^@/,'')
    .replace(/^https?:\/\/shedevrum\.ai\/@?/i,'')
    .replace(/[/?#].*$/,'').trim();

  function collectText(o,out=[],depth=0) {
    if(depth>5 || o==null) return out;
    if(typeof o==='string') {out.push(o);return out;}
    if(Array.isArray(o)) {
      o.slice(0,100).forEach(x=>collectText(x,out,depth+1));
      return out;
    }
    if(typeof o==='object') {
      Object.entries(o).slice(0,100).forEach(([k,v])=>{
        if(!/url|image|video|preview|avatar|cover|thumbnail/i.test(k))
          collectText(v,out,depth+1);
      });
    }
    return out;
  }

  function record(p) {
    if(!p || !p.id) return null;
    const raw = Number(p.createdAt || 0);
    const date = raw ? new Date(raw*1000) : null;
    const validDate = date && !Number.isNaN(date.getTime()) ? date : null;

    return {
      id:String(p.id),
      kind:String(p.kind || 'other'),
      author:String(p.user?.nick || p.user?.name || ''),
      date:validDate,
      thumb:p.previewURL || (p.urls && p.urls.original) || p.url || '',
      link:p.postURL || ('https://shedevrum.ai/post/'+encodeURIComponent(p.id)+'/'),
      searchable:collectText(p).join(' ')
    };
  }

  function updateYears() {
    const old = $('ns-year').value;
    const years = [...new Set(
      state.posts.map(p=>p.date?.getFullYear())
        .filter(y=>y && y>2000 && y<2100)
    )].sort((a,b)=>b-a);

    $('ns-year').innerHTML =
      '<option value="all">Любой год</option>' +
      years.map(y=>`<option value="${y}">${y}</option>`).join('');

    if(years.includes(Number(old))) $('ns-year').value=old;
  }

  function render(list) {
    const root = $('ns-results');
    root.replaceChildren();

    if(!list.length) {
      const e = document.createElement('div');
      e.className = 'ns-empty';
      e.textContent = state.posts.length
        ? 'Совпадений нет. Измени запрос или фильтры.'
        : 'Публикации ещё не загружены.';
      root.append(e);
      return;
    }

    for(const p of list) {
      const a = document.createElement('a');
      a.className = 'ns-card';
      a.href = p.link;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';

      if(p.thumb) {
        const tile = document.createElement('div');
        tile.className = 'ns-tile';
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = p.thumb;
        img.alt = '';
        img.onerror = () => {
          tile.replaceChildren(Object.assign(document.createElement('div'),{
            textContent:'Миниатюра недоступна',
            className:'ns-noimage'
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
      title.textContent = (p.author?'@'+p.author+' · ':'') +
        (labels[p.kind] || p.kind);

      const date = document.createElement('div');
      date.className = 'ns-muted';
      date.textContent = p.date
        ? p.date.toLocaleDateString('ru')
        : 'Дата не указана';

      const excerpt = document.createElement('div');
      excerpt.className = 'ns-muted';
      excerpt.textContent = p.searchable.slice(0,110);

      meta.append(title,date,excerpt);
      a.append(meta);
      root.append(a);
    }
  }

  function search() {
    const words = norm($('ns-query').value).split(' ').filter(Boolean);
    const author = norm($('ns-author').value).replace(/^@/,'');
    const kind = $('ns-kind').value;
    const year = $('ns-year').value;
    const month = $('ns-month').value;

    const list = state.posts.filter(p =>
      words.every(w=>norm(p.searchable+' '+p.author).includes(w)) &&
      (!author || norm(p.author).replace(/^@/,'').includes(author)) &&
      (kind==='all' || p.kind===kind) &&
      (year==='all' || p.date?.getFullYear()===Number(year)) &&
      (month==='all' || (p.date && p.date.getMonth()+1===Number(month)))
    ).sort((a,b)=>(b.date?.getTime()||0)-(a.date?.getTime()||0));

    render(list);
    status(`Показано ${list.length} из ${state.posts.length} публикаций @${state.nick||'—'}. Поиск по текстовым данным, автору и дате.`);
  }

  const sleep = ms => new Promise(r=>setTimeout(r,ms));

  async function load(reset=true) {
    if(state.busy) return;

    let nick = cleanNick($('ns-author').value) || cleanNick(pathNick());

    if(!nick) {
      try {
        const meResponse = await fetch('/api/v1/user',{credentials:'include'});
        if(meResponse.ok) {
          const me = await meResponse.json();
          nick = cleanNick(me.nick || (me.user && me.user.nick) || '');
        }
      } catch(_) {}
    }

    if(!nick) {
      status('Не найден профиль. Открой свой профиль или введи @ник автора.');
      return;
    }

    const openedNick = cleanNick(pathNick());
    if(openedNick.toLowerCase() !== nick.toLowerCase()) {
      status(`Открываю профиль @${nick}. После перехода нажми «Загрузить публикации» ещё раз.`);
      location.href = 'https://shedevrum.ai/@'+encodeURIComponent(nick)+'/';
      return;
    }

    if(!document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/)) {
      status('Не найдена cookie csrf_token. Проверь вход в Шедеврум и обнови страницу.');
      return;
    }

    if(reset) {
      state.posts=[];
      state.next='';
      state.nick=nick;
      $('ns-results').replaceChildren();
    }

    state.busy=true;
    $('ns-load').disabled=true;
    $('ns-more').disabled=true;

    let next=state.next||'',pages=0,totalAdded=0,albums=0;

    try {
      do {
        const url='/api/v1/users/@'+encodeURIComponent(nick)+
          '/feed?content=combined&amount=100&appPlatform=web'+
          (next?'&startFrom='+encodeURIComponent(next):'');

        status(`Загружаю @${nick}: страница ${pages+1}, получено ${state.posts.length}…`);

        let response,tries=0;
        while(true) {
          response=await fetch(url,{credentials:'include'});
          if(response.ok) break;
          if(++tries>=4) throw new Error('сайт ответил HTTP '+response.status);
          status(`Ответ сервера ${response.status}; повтор ${tries}/3…`);
          await sleep(2000*tries);
        }

        const data=await response.json();
        if(!data || !Array.isArray(data.posts))
          throw new Error('неожиданный формат ответа API: '+Object.keys(data||{}).join(', '));

        const seen=new Set(state.posts.map(p=>p.id));
        let pageAdded=0;

        for(const raw of data.posts) {
          if(!raw || !raw.id || seen.has(String(raw.id))) continue;
          seen.add(String(raw.id));
          if(raw.kind==='album') {albums++;continue;}
          if(raw.user && raw.user.nick &&
             raw.user.nick.toLowerCase()!==nick.toLowerCase()) continue;

          const p=record(raw);
          if(!p) continue;
          state.posts.push(p);
          pageAdded++;
          totalAdded++;
        }

        next=data.next||'';
        state.next=next;
        pages++;
        updateYears();
        search();
        $('ns-more').disabled=!next;

        status(`@${nick}: страница ${pages}; новых ${pageAdded}; всего ${state.posts.length}${albums?`; альбомов пропущено ${albums}`:''}.`);
        await sleep(300);
      } while(next && pages<2000);

      state.nick=nick;
      $('ns-find').disabled=state.posts.length===0;
      $('ns-year').disabled=state.posts.length===0;
      $('ns-month').disabled=state.posts.length===0;
      search();

      status(`Готово: @${nick}. Загружено ${state.posts.length} публикаций (${totalAdded} новых в этой загрузке). ${state.next?'Есть следующая страница.':'Других страниц API не вернул.'}`);
    } catch(e) {
      status(`Ошибка загрузки @${nick}: ${e.message}. Получено ${state.posts.length}. Можно повторить.`);
    } finally {
      state.busy=false;
      $('ns-load').disabled=false;
      $('ns-more').disabled=!state.next;
    }
  }

  function clear() {
    state.posts=[];
    state.next='';
    state.nick='';
    $('ns-query').value='';
    $('ns-author').value='';
    $('ns-kind').value='all';
    $('ns-year').innerHTML='<option value="all">Любой год</option>';
    $('ns-year').disabled=true;
    $('ns-month').value='all';
    $('ns-month').disabled=true;
    $('ns-find').disabled=true;
    render([]);
    status('Результаты очищены из оперативной памяти.');
  }

  launch.addEventListener('click',()=>panel.style.display='flex');
  $('ns-close').addEventListener('click',()=>{
    panel.style.display='none';
    clear();
  });
  $('ns-load').addEventListener('click',()=>load(true));
  $('ns-more').addEventListener('click',()=>load(false));
  $('ns-find').addEventListener('click',search);
  $('ns-clear').addEventListener('click',clear);
  ['ns-kind','ns-year','ns-month'].forEach(id=>
    $(id).addEventListener('change',search)
  );
  ['ns-query','ns-author'].forEach(id=>
    $(id).addEventListener('keydown',e=>{
      if(e.key==='Enter') search();
    })
  );
  window.addEventListener('pagehide',()=>state.posts.length=0,{once:true});

  // Восстановление кнопки и панели после перерисовки сайта.
  function ensureMounted() {
    if(!document.head.querySelector('#nelli-search-style') && document.head)
      document.head.appendChild(styleElement);

    if(!document.body) return;

    if(!launch.isConnected) document.body.appendChild(launch);
    if(!panel.isConnected) document.body.appendChild(panel);
  }

  const mountObserver = new MutationObserver(()=>{
    ensureMounted();
  });

  function startObserver() {
    if(document.documentElement) {
      mountObserver.observe(document.documentElement,{
        childList:true,
        subtree:true
      });
    }
    ensureMounted();
  }

  window.__NELLI_SEARCH_V153__ = {
    ensure:ensureMounted,
    observer:mountObserver
  };

  startObserver();
})();
