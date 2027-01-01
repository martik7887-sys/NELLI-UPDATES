// ==UserScript==
// @name         Шедеврум — Проверка видимости аккаунта
// @namespace    http://scriptcat.org/
// @version      3.4
// @description  Сравнивает два списка постов: со входом и без
// @author       Junia
// @match        https://shedevrum.ai/*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function () {
    'use strict';

    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const page = () => location.pathname.replace(/\/+$/, '') || '/';
    const key = kind => 'nelli_vis2:' + kind + ':' + page();
    const read = kind => { try { return JSON.parse(localStorage.getItem(key(kind))); } catch (e) { return null; } };
    const write = (kind, v) => { try { localStorage.setItem(key(kind), JSON.stringify(v)); return true; } catch (e) { return false; } };
    const idOf = a => (a.getAttribute('href').match(/\/post\/(\w+)/) || [])[1];

    let busy = false, stop = false, note = '';

    const panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;right:12px;bottom:80px;z-index:2147483647;width:240px;background:#160b26;color:#fff;border:2px solid #8b5cf6;border-radius:12px;padding:10px;font:13px/1.4 sans-serif';
    const button = (color) => {
        const b = document.createElement('button');
        b.style.cssText = `display:block;width:100%;margin-bottom:6px;padding:8px;border:0;border-radius:8px;cursor:pointer;color:#fff;background:${color}`;
        panel.appendChild(b);
        return b;
    };
    const main = button('#7c3aed');
    const reset = button('#3b2a55');
    const toggle = button('#9f1239');
    const info = document.createElement('div');
    info.style.whiteSpace = 'pre-line';
    panel.appendChild(info);
    reset.textContent = '🗑 Начать заново';

    // Выключатель прячет значки, списки и результат не стирает
    let on = true;
    try { on = localStorage.getItem('nelli_vis2:off') !== '1'; } catch (e) {}
    const label = () => toggle.textContent = on ? '👁 Значки: ВКЛ' : '🚫 Значки: ВЫКЛ';
    toggle.onclick = () => {
        on = !on;
        try { localStorage.setItem('nelli_vis2:off', on ? '0' : '1'); } catch (e) {}
        label();
        mark();
    };
    label();

    // Свёрнутый вид: маленький кружок с глазом, выбор запоминается
    const bubble = document.createElement('button');
    bubble.textContent = '👁';
    bubble.title = 'Проверка видимости';
    bubble.style.cssText = 'position:fixed;right:12px;bottom:80px;z-index:2147483647;width:40px;height:40px;border-radius:50%;border:2px solid #8b5cf6;background:#160b26;color:#fff;font-size:20px;cursor:pointer;padding:0';
    const fold = button('#4b5563');
    fold.textContent = '➖ Свернуть';
    panel.insertBefore(fold, main);
    let folded = true;
    try { folded = localStorage.getItem('nelli_vis2:folded') !== '0'; } catch (e) {}
    const show = () => {
        panel.style.display = folded ? 'none' : 'block';
        bubble.style.display = folded ? 'block' : 'none';
    };
    const setFolded = v => {
        folded = v;
        try { localStorage.setItem('nelli_vis2:folded', v ? '1' : '0'); } catch (e) {}
        show();
    };
    fold.onclick = () => setFolded(true);
    bubble.onclick = () => setFolded(false);
    show();

    // Гость видит на странице кнопку «Войти»
    const isGuest = () => [...document.querySelectorAll('button, a')]
        .some(e => e.textContent.trim() === 'Войти' && e.getClientRects().length > 0);

    // Переносим списки из версии 3.3; длинный список гостевым быть не может
    function migrate() {
        if (read('guest') || read('auth')) return;
        const old = kind => {
            try { return JSON.parse(localStorage.getItem('nelli_red_eye_v3:' + kind + ':' + page())).ids; }
            catch (e) { return null; }
        };
        [old('guest'), old('auth')].forEach(ids => {
            if (ids) write(ids.length > 30 ? 'auth' : 'guest', ids);
        });
        recompare();
    }

    function recompare() {
        const guest = read('guest'), auth = read('auth');
        if (guest && auth) write('result', compare(guest, auth));
    }

    function save(ids) {
        const slot = isGuest() ? 'guest' : 'auth';
        if (!write(slot, ids)) { note = '❌ Не удалось сохранить'; return; }
        recompare();
        note = `✅ Сохранено как ${slot === 'guest' ? 'ГОСТЬ' : 'ВХОД'}: ${ids.length}`;
        if (slot === 'auth' && ids.length <= 30) note += '\n⚠️ Со входом только 30. Долистайте сами и нажмите «Взять загруженное»';
    }

    function render() {
        if (busy) return;
        migrate();
        const guest = read('guest'), auth = read('auth'), result = read('result');
        main.textContent = '🔍 Пролистать и собрать';
        let text = `Сейчас вы: ${isGuest() ? 'ГОСТЬ' : 'В АККАУНТЕ'}\nГость: ${guest ? guest.length : 'нет'}\nСо входом: ${auth ? auth.length : 'нет'}`;
        if (result) {
            const n = s => Object.values(result).filter(v => v === s).length;
            text += `\n🟢 В обоих: ${n('🟢')}\n👁 Только со входом: ${n('👁')}\n🟡 Только без входа: ${n('🟡')}\n⚪ Дальше гостевой ленты: ${n('⚪')}`;
        }
        info.textContent = `${text}${note ? '\n' + note : ''}\nv3.4 • ${page()}`;
    }

    // Посты для календаря: ссылка → превью
    const found = new Map();
    // Один пост = одна запись, как бы ни была написана ссылка на него
    const norm = href => {
        const m = href.match(/\/post\/([\w-]+)/);
        return m ? '/post/' + m[1] + '/' : href;
    };
    const unique = entries => {
        const map = new Map();
        entries.forEach(([href, src]) => { const k = norm(href); if (src || !map.has(k)) map.set(k, src); });
        return [...map];
    };
    function remember() {
        document.querySelectorAll('a[href*="/post/"]').forEach(a => {
            if (a.closest('.nelli-cal')) return;
            const href = norm(a.getAttribute('href'));
            const img = (a.closest('article') || a).querySelector('img');
            const src = img ? img.currentSrc || img.src : '';
            if (!found.has(href) || (src && !src.startsWith('data:'))) found.set(href, src);
        });
    }

    // Дата из номера поста (как в сканере)
    function dateOf(href) {
        const h = ((href.match(/\/post\/([\w-]+)/) || [])[1] || '').replace(/-/g, '').toLowerCase();
        if (!/^[0-9a-f]{32}$/.test(h) || h[12] !== '1') return null;
        const t = BigInt('0x' + h.slice(13, 16) + h.slice(8, 12) + h.slice(0, 8));
        const d = new Date(Number((t - 122192928000000000n) / 10000n));
        return d.getFullYear() >= 2020 && d.getFullYear() <= 2100 ? d : null;
    }

    const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
    const el = (tag, css, text) => {
        const e = document.createElement(tag);
        e.style.cssText = css;
        if (text) e.textContent = text;
        return e;
    };
    const control = 'padding:8px 12px;border:0;border-radius:8px;background:#7c3aed;color:#fff;cursor:pointer';
    let calendar = null;

    function openCalendar() {
        if (calendar) calendar.remove();
        const posts = unique(read('posts') || []);
        calendar = el('div', 'position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#160b26;color:#fff;padding:16px;font:14px sans-serif');
        calendar.className = 'nelli-cal';
        const bar = el('div', 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px');
        const year = el('select', control), month = el('select', control);
        const collect = el('button', control, '🔄 Собрать посты');
        const close = el('button', control, '✖ Закрыть');
        const count = el('span', '');
        const grid = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px');
        const dated = posts.map(([href, src]) => ({ href, src, date: dateOf(href) }));

        year.add(new Option('Все годы', ''));
        [...new Set(dated.filter(p => p.date).map(p => p.date.getFullYear()))].sort((a, b) => b - a)
            .forEach(y => year.add(new Option(y, y)));
        month.add(new Option('Все месяцы', ''));
        MONTHS.forEach((m, i) => month.add(new Option(m, i)));

        // Значки из последнего сравнения, если оно было в этом браузере
        const result = (on && read('result')) || {};

        function draw() {
            const list = dated.filter(p =>
                (!year.value || (p.date && p.date.getFullYear() === +year.value)) &&
                (!month.value || (p.date && p.date.getMonth() === +month.value)))
                .sort((a, b) => (b.date || 0) - (a.date || 0));
            count.textContent = posts.length ? `Найдено: ${list.length} из ${posts.length}` : 'Сначала нажмите «Собрать посты»';
            grid.textContent = '';
            list.forEach(p => {
                const a = el('a', 'color:#c4b5fd;text-decoration:none;text-align:center');
                a.href = p.href;
                a.target = '_blank';
                if (p.src) {
                    const img = el('img', 'width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:10px');
                    img.loading = 'lazy';
                    img.src = p.src;
                    a.appendChild(img);
                }
                const status = result[(p.href.match(/\/post\/(\w+)/) || [])[1]];
                const day = p.date ? p.date.toLocaleDateString('ru-RU') : 'без даты';
                a.appendChild(el('div', '', status ? `${status} ${day}` : day));
                grid.appendChild(a);
            });
        }

        year.onchange = month.onchange = draw;
        close.onclick = () => { stop = true; calendar.remove(); calendar = null; };
        collect.onclick = async () => {
            if (busy) return;
            busy = true; stop = false;
            const where = page();
            calendar.style.display = 'none';
            const ids = await scan();
            busy = false;
            if (ids && page() === where) {
                // Превью прежних сборов остаются, новые добавляются
                const all = unique([...(read('posts') || []), ...found]);
                if (!write('posts', all)) note = '❌ Не хватает места для календаря';
            }
            render();
            if (calendar) openCalendar();
        };

        bar.append(year, month, collect, close, count);
        calendar.append(bar, grid);
        document.documentElement.appendChild(calendar);
        draw();
    }

    const dates = button('#0f766e');
    dates.textContent = '📅 По месяцам';
    dates.onclick = () => { if (!busy) openCalendar(); };
    panel.insertBefore(dates, info);

    // Прыжок вниз, пауза, сбор; стоп после 10 кругов без новых постов
    async function scan() {
        const ids = new Set(), start = page();
        found.clear();
        const collect = () => {
            remember();
            document.querySelectorAll('a[href*="/post/"]').forEach(a => {
                if (!a.closest('.nelli-cal') && idOf(a)) ids.add(idOf(a));
            });
        };
        let idle = 0, height = 0;
        window.scrollTo(0, 0);
        await sleep(1000);
        collect();
        while (idle < 10 && !stop && page() === start) {
            const before = ids.size;
            if (idle) { window.scrollBy(0, -window.innerHeight); await sleep(500); }
            window.scrollTo(0, document.documentElement.scrollHeight);
            await sleep(2500);
            collect();
            const now = document.documentElement.scrollHeight;
            idle = ids.size === before && now === height ? idle + 1 : 0;
            height = now;
            info.textContent = `Листаю… найдено ${ids.size}`;
        }
        return stop || page() !== start ? null : [...ids];
    }

    function compare(a, b) {
        // Длинный список считаем полным, короткий гостевым
        const [guest, full] = a.length <= b.length ? [a, b] : [b, a];
        const open = new Set(guest), all = new Set(full);
        const edge = full.reduce((m, id, i) => open.has(id) ? i : m, -1);
        const result = {};
        full.forEach((id, i) => result[id] = open.has(id) ? '🟢' : i < edge ? '👁' : '⚪');
        guest.forEach(id => { if (!all.has(id)) result[id] = '🟡'; });
        return result;
    }

    main.onclick = async () => {
        if (busy) { stop = true; return; }
        busy = true; stop = false; note = '';
        main.textContent = '⏹ Остановить';
        const ids = await scan();
        busy = false;
        if (!ids || !ids.length) note = '❌ Прервано или постов нет';
        else save(ids);
        render();
    };

    reset.onclick = () => {
        if (busy) return;
        try { localStorage.removeItem('nelli_red_eye_v3:guest:' + page()); localStorage.removeItem('nelli_red_eye_v3:auth:' + page()); ['guest', 'auth', 'result'].forEach(k => localStorage.removeItem(key(k))); } catch (e) {}
        note = '';
        render();
    };

    const take = button('#1d4ed8');
    take.textContent = '📥 Взять загруженное';
    take.onclick = () => {
        if (busy) return;
        const ids = [...new Set([...document.querySelectorAll('a[href*="/post/"]')]
            .filter(a => !a.closest('.nelli-cal')).map(idOf).filter(Boolean))];
        if (ids.length) save(ids); else note = '❌ Постов на странице нет';
        render();
    };
    panel.insertBefore(take, info);

    function mark() {
        const result = (on && read('result')) || {};
        document.querySelectorAll('a[href*="/post/"]').forEach(a => {
            if (a.closest('.nelli-cal')) return;
            const card = a.closest('article') || a;
            const status = result[idOf(a)];
            let el = card.querySelector('.nelli-vis');
            if (!status) { if (el) el.remove(); return; }
            if (!el) {
                el = document.createElement('span');
                el.className = 'nelli-vis';
                el.style.cssText = 'position:absolute;bottom:8px;right:8px;z-index:50;font-size:26px;pointer-events:none';
                if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
                card.appendChild(el);
            }
            if (el.textContent !== status) el.textContent = status;
        });
    }

    let last = '';
    function tick() {
        if (!panel.isConnected) document.documentElement.appendChild(panel);
        if (!bubble.isConnected) document.documentElement.appendChild(bubble);
        mark();
        if (!busy && last !== page()) { last = page(); note = ''; render(); }
    }
    tick();
    setInterval(tick, 1000);
})();
