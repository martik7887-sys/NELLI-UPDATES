// ==UserScript==
// @name         Шедеврум — Проверка видимости аккаунта
// @namespace    http://scriptcat.org/
// @version      3.17
// @description  Сравнение лент и архив невидимок с превью и ссылками
// @author       Junia
// @match        https://shedevrum.ai/*
// @grant        none
// @run-at       document-end
// @updateURL    https://raw.githubusercontent.com/martik7887-sys/NELLI-UPDATES/main/NELLI_RED_EYE_v3_17.user.js
// @downloadURL  https://raw.githubusercontent.com/martik7887-sys/NELLI-UPDATES/main/NELLI_RED_EYE_v3_17.user.js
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

    const button = color => {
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

    const isGuest = () => [...document.querySelectorAll('button, a')]
        .some(e => e.textContent.trim() === 'Войти' && e.getClientRects().length > 0);

    // Перенос старых списков
    function migrate() {
        if (read('guest') || read('auth')) return;

        const old = kind => {
            try {
                return JSON.parse(localStorage.getItem('nelli_red_eye_v3:' + kind + ':' + page())).ids;
            } catch (e) {
                return null;
            }
        };

        const guest = old('guest');
        const auth = old('auth');

        if (guest) write('guest', guest);
        if (auth) write('auth', auth);

        recompare();
    }

    function recompare() {
        const guest = read('guest');
        const auth = read('auth');

        if (guest && auth) {
            const result = compare(guest, auth);
            write('result', result);
            updateShadowArchive(result, guest, auth);
        }
    }

    // Постоянный архив публикаций, отсутствовавших в гостевой ленте
    function updateShadowArchive(result, guestIds, authIds) {
        const archive = read('shadowArchive') || {};
        const guest = new Set(guestIds.map(String));
        const auth = new Set(authIds.map(String));
        const thumbs = new Map();

        unique(read('posts') || []).forEach(([href, src]) => {
            const id = (href.match(/\/post\/([\w-]+)/) || [])[1];
            if (id) thumbs.set(id, { href: norm(href), src: src || '' });
        });

        found.forEach((src, href) => {
            const id = (href.match(/\/post\/([\w-]+)/) || [])[1];
            if (id) {
                const old = thumbs.get(id) || {};
                thumbs.set(id, {
                    href: norm(href),
                    src: src || old.src || ''
                });
            }
        });

        const now = new Date().toISOString();

        Object.entries(result).forEach(([id, status]) => {
            if (status === '👁') {
                const media = thumbs.get(id) || {};
                const old = archive[id] || {};

                archive[id] = {
                    id,
                    href: media.href || old.href || '/post/' + id + '/',
                    src: media.src || old.src || '',
                    firstSeen: old.firstSeen || now,
                    lastSeen: now,
                    state: 'missing'
                };
            }
        });

        Object.keys(archive).forEach(id => {
            if (guest.has(id)) {
                archive[id].state = 'returned';
                archive[id].lastSeen = now;
            } else if (!auth.has(id)) {
                archive[id].state = 'not-in-account';
            }
        });

        write('shadowArchive', archive);
    }

    function save(ids) {
        const slot = isGuest() ? 'guest' : 'auth';

        if (!write(slot, ids)) {
            note = '❌ Не удалось сохранить';
            return;
        }

        recompare();
        note = `✅ Сохранено как ${slot === 'guest' ? 'ГОСТЬ' : 'ВХОД'}: ${ids.length}`;

        if (slot === 'auth' && ids.length <= 30) {
            note += '\n⚠️ Со входом только 30. Долистайте сами и нажмите «Взять загруженное»';
        }
    }

    function render() {
        if (busy) return;

        migrate();

        const guest = read('guest');
        const auth = read('auth');
        const result = read('result');

        main.textContent = '🔍 Пролистать и собрать';

        let text =
            `Сейчас вы: ${isGuest() ? 'ГОСТЬ' : 'В АККАУНТЕ'}\n` +
            `Гость: ${guest ? guest.length : 'нет'}\n` +
            `Со входом: ${auth ? auth.length : 'нет'}`;

        if (result) {
            const n = s => Object.values(result).filter(v => v === s).length;

            text +=
                `\n🟢 В обоих: ${n('🟢')}` +
                `\n👁 Только в аккаунте: ${n('👁')}` +
                `\n🟡 Только в гостевом дампе: ${n('🟡')}`;
        }

        info.textContent = `${text}${note ? '\n' + note : ''}\nv3.17 • ${page()}`;
    }

    const found = new Map();

    const norm = href => {
        const m = href.match(/\/post\/([\w-]+)/);
        return m ? '/post/' + m[1] + '/' : href;
    };

    const unique = entries => {
        const map = new Map();

        entries.forEach(([href, src]) => {
            const k = norm(href);
            if (src || !map.has(k)) map.set(k, src);
        });

        return [...map];
    };

    function remember() {
        document.querySelectorAll('a[href*="/post/"]').forEach(a => {
            if (a.closest('.nelli-cal')) return;

            const href = norm(a.getAttribute('href'));
            const img = (a.closest('article') || a).querySelector('img');
            const src = img ? img.currentSrc || img.src : '';

            if (!found.has(href) || (src && !src.startsWith('data:'))) {
                found.set(href, src);
            }
        });
    }

    function dateOf(href) {
        const h = ((href.match(/\/post\/([\w-]+)/) || [])[1] || '')
            .replace(/-/g, '').toLowerCase();

        if (!/^[0-9a-f]{32}$/.test(h) || h[12] !== '1') return null;

        const t = BigInt('0x' + h.slice(13, 16) + h.slice(8, 12) + h.slice(0, 8));
        const d = new Date(Number((t - 122192928000000000n) / 10000n));

        return d.getFullYear() >= 2020 && d.getFullYear() <= 2100 ? d : null;
    }

    const MONTHS = [
        'январь', 'февраль', 'март', 'апрель',
        'май', 'июнь', 'июль', 'август',
        'сентябрь', 'октябрь', 'ноябрь', 'декабрь'
    ];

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

        calendar = el(
            'div',
            'position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#160b26;color:#fff;padding:16px;font:14px sans-serif'
        );

        calendar.className = 'nelli-cal';

        const bar = el('div', 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px');
        const year = el('select', control);
        const month = el('select', control);
        const collect = el('button', control, '🔄 Собрать посты');
        const close = el('button', control, '✖ Закрыть');
        const count = el('span', '');
        const grid = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px');

        const dated = posts.map(([href, src]) => ({
            href,
            src,
            date: dateOf(href)
        }));

        year.add(new Option('Все годы', ''));

        [...new Set(dated.filter(p => p.date).map(p => p.date.getFullYear()))]
            .sort((a, b) => b - a)
            .forEach(y => year.add(new Option(y, y)));

        month.add(new Option('Все месяцы', ''));

        MONTHS.forEach((m, i) => month.add(new Option(m, i)));

        const result = (on && read('result')) || {};

        function draw() {
            const list = dated.filter(p =>
                (!year.value || (p.date && p.date.getFullYear() === +year.value)) &&
                (!month.value || (p.date && p.date.getMonth() === +month.value))
            ).sort((a, b) => (b.date || 0) - (a.date || 0));

            count.textContent = posts.length
                ? `Найдено: ${list.length} из ${posts.length}`
                : 'Сначала нажмите «Собрать посты»';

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
        close.onclick = () => {
            stop = true;
            calendar.remove();
            calendar = null;
        };

        collect.onclick = async () => {
            if (busy) return;

            busy = true;
            stop = false;

            const where = page();
            calendar.style.display = 'none';

            const ids = await scan();
            busy = false;

            if (ids && page() === where) {
                const all = unique([...(read('posts') || []), ...found]);

                if (!write('posts', all)) {
                    note = '❌ Не хватает места для календаря';
                }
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
    dates.onclick = () => {
        if (!busy) openCalendar();
    };

    panel.insertBefore(dates, info);

    const galleryBtn = button('#a21caf');
    galleryBtn.textContent = '🔎 Показать публикации в тени';
    panel.insertBefore(galleryBtn, info);

    function openGallery(initial = 'shadow') {
        const result = read('result') || {};
        const stored = unique(read('posts') || []);
        const byId = new Map();

        stored.forEach(([href, src]) => {
            const id = (href.match(/\/post\/([\w-]+)/) || [])[1];
            if (id) byId.set(id, { href: norm(href), src: src || '' });
        });

        found.forEach((src, href) => {
            const id = (href.match(/\/post\/([\w-]+)/) || [])[1];
            if (id && !byId.has(id)) {
                byId.set(id, { href: norm(href), src: src || '' });
            }
        });

        const overlay = el(
            'div',
            'position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#160b26;color:#fff;padding:16px;font:14px sans-serif'
        );

        overlay.className = 'nelli-cal';

        const bar = el('div', 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:14px');
        const filter = el('select', control);

        [
            ['shadow', '👁 Невидимки'],
            ['👁', '👁 Только в аккаунте'],
            ['🟢', '🟢 В обоих списках'],
            ['🟡', '🟡 Только в гостевом списке'],
            ['all', 'Все метки']
        ].forEach(([v, t]) => filter.add(new Option(t, v)));

        filter.value = initial;

        const count = el('span', '');
        const close = el('button', control, '✖ Закрыть');
        const grid = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:12px');

        function draw() {
            const entries = Object.entries(result).filter(([id, status]) =>
                filter.value === 'all' ||
                (filter.value === 'shadow' ? status === '👁' : status === filter.value)
            );

            count.textContent = `Найдено: ${entries.length}`;
            grid.textContent = '';

            entries.forEach(([id, status]) => {
                const p = byId.get(id);
                const href = p ? p.href : '/post/' + id + '/';

                const a = el('a', 'display:block;color:#fff;text-decoration:none;background:#2b1740;border-radius:10px;padding:7px;text-align:center');
                a.href = href;
                a.target = '_blank';
                a.rel = 'noopener';

                if (p && p.src) {
                    const img = el('img', 'width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:7px;background:#12091d');
                    img.loading = 'lazy';
                    img.src = p.src;
                    a.appendChild(img);
                } else {
                    a.appendChild(el('div', 'height:110px;display:grid;place-items:center;background:#3b2452;border-radius:7px;font-size:30px', '🖼️'));
                }

                a.appendChild(el('div', 'padding-top:7px;font-weight:bold', `${status} ${id.slice(0,10)}`));
                a.appendChild(el('div', 'font-size:11px;color:#c4b5fd', p && p.src ? 'Открыть публикацию ↗' : 'Открыть ссылку ↗'));

                grid.appendChild(a);
            });
        }

        filter.onchange = draw;
        close.onclick = () => overlay.remove();

        bar.append(filter, count, close);
        overlay.append(bar, grid);

        document.documentElement.appendChild(overlay);
        draw();
    }

    galleryBtn.onclick = () => openGallery('shadow');

    const archiveBtn = button('#0f766e');
    archiveBtn.textContent = '🗂 Архив невидимок';
    panel.insertBefore(archiveBtn, info);

    function openArchive() {
        const archive = read('shadowArchive') || {};

        const entries = Object.values(archive).sort((a, b) =>
            (b.lastSeen || '').localeCompare(a.lastSeen || '')
        );

        const overlay = el(
            'div',
            'position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#160b26;color:#fff;padding:16px;font:14px sans-serif'
        );

        overlay.className = 'nelli-cal';

        const bar = el('div', 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:14px');
        const filter = el('select', control);

        [
            ['all', 'Все записи'],
            ['missing', '👁 Сейчас нет в гостевой ленте'],
            ['returned', '🟢 Вернулись в гостевую ленту'],
            ['not-in-account', '⚪ Нет в текущем аккаунте']
        ].forEach(([v, t]) => filter.add(new Option(t, v)));

        const count = el('span', '');
        const exportBtn = el('button', control, '💾 Экспорт архива');
        const close = el('button', control, '✖ Закрыть');
        const grid = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:12px');

        function draw() {
            const list = entries.filter(p =>
                filter.value === 'all' || p.state === filter.value
            );

            count.textContent = `Записей: ${list.length}`;
            grid.textContent = '';

            list.forEach(p => {
                const a = el('a', 'display:block;color:#fff;text-decoration:none;background:#2b1740;border-radius:10px;padding:7px;text-align:center');
                a.href = p.href;
                a.target = '_blank';
                a.rel = 'noopener';

                if (p.src) {
                    const img = el('img', 'width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:7px;background:#12091d');
                    img.loading = 'lazy';
                    img.src = p.src;
                    a.appendChild(img);
                } else {
                    a.appendChild(el('div', 'height:110px;display:grid;place-items:center;background:#3b2452;border-radius:7px;font-size:30px', '🖼️'));
                }

                const label =
                    p.state === 'missing' ? '👁 Нет в гостевой ленте' :
                    p.state === 'returned' ? '🟢 Вернулась' :
                    '⚪ Нет в аккаунте';

                a.appendChild(el('div', 'padding-top:7px;font-weight:bold', `${label} · ${p.id.slice(0,10)}`));
                a.appendChild(el('div', 'font-size:11px;color:#c4b5fd', 'Открыть публикацию ↗'));

                grid.appendChild(a);
            });
        }

        filter.onchange = draw;

        exportBtn.onclick = () => {
            const blob = new Blob([
                JSON.stringify({
                    type: 'nelli-red-eye-shadow-archive',
                    version: 1,
                    items: entries
                }, null, 2)
            ], { type: 'application/json' });

            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'nelli-red-eye-archive.json';
            a.click();

            setTimeout(() => URL.revokeObjectURL(url), 1000);
        };

        close.onclick = () => overlay.remove();

        bar.append(filter, count, exportBtn, close);
        overlay.append(bar, grid);

        document.documentElement.appendChild(overlay);
        draw();
    }

    archiveBtn.onclick = openArchive;

    async function scan() {
        const ids = new Set();
        const start = page();

        found.clear();

        const collect = () => {
            remember();

            document.querySelectorAll('a[href*="/post/"]').forEach(a => {
                if (!a.closest('.nelli-cal') && idOf(a)) ids.add(idOf(a));
            });
        };

        let idle = 0;
        let height = 0;

        window.scrollTo(0, 0);
        await sleep(1000);
        collect();

        while (idle < 10 && !stop && page() === start) {
            const before = ids.size;

            if (idle) {
                window.scrollBy(0, -window.innerHeight);
                await sleep(500);
            }

            window.scrollTo(0, document.documentElement.scrollHeight);
            await sleep(2500);
            collect();

            const now = document.documentElement.scrollHeight;
            idle = ids.size === before && now === height ? idle + 1 : 0;
            height = now;

            info.textContent = `Листаю… найдено ${ids.size}`;
        }

        if (stop || page() !== start) return null;

        const saved = unique([...(read('posts') || []), ...found]);

        if (!write('posts', saved)) {
            note = '⚠️ Список ID собран, но миниатюры не удалось сохранить (нехватка места).';
        }

        return [...ids];
    }

    function compare(guestIds, authIds) {
        const guest = new Set(guestIds.map(String));
        const auth = new Set(authIds.map(String));
        const result = {};

        const list = [...auth];
        const edge = list.reduce((m, id, i) => guest.has(id) ? i : m, -1);
        list.forEach((id, i) => {
            result[id] = guest.has(id) ? '🟢' : i < edge ? '👁' : '⚪';
        });

        guest.forEach(id => {
            if (!auth.has(id)) result[id] = '🟡';
        });

        return result;
    }

    function extractIds(data) {
        let value = data;

        if (typeof value === 'string') value = JSON.parse(value);

        if (Array.isArray(value)) {
            if (value.every(x => typeof x === 'string' || typeof x === 'number')) {
                return [...new Set(value.map(x => {
                    const t = String(x);
                    return t.match(/\/post\/([\w-]+)/)?.[1] || t;
                }))];
            }

            if (value.every(x => Array.isArray(x) && x.length)) {
                return [...new Set(
                    value.map(x => String(x[0]).match(/\/post\/([\w-]+)/)?.[1]).filter(Boolean)
                )];
            }
        }

        if (value && typeof value === 'object') {
            for (const k of ['ids', 'postIds', 'post_ids', 'items', 'posts', 'data']) {
                if (Array.isArray(value[k])) return extractIds(value[k]);
            }

            if (value.result && typeof value.result === 'object') {
                return Object.keys(value.result);
            }
        }

        const posts = value && typeof value === 'object' && !Array.isArray(value) ? (value.posts || value) : null;
        if (posts) {
            const ids = Object.entries(posts)
                .map(([k, p]) => (String((p && p.postUrl) || '').match(/\/post\/([\w-]+)/) || [])[1] || (/^[0-9a-f]{32}$/i.test(k) ? k : null))
                .filter(Boolean);
            if (ids.length) return ids;
        }
        throw new Error('Не найден список ID публикаций в файле. Нужен JSON-дамп со списком ID или ссылок /post/.');
    }

    function importDump(slot) {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,.txt,application/json,text/plain';

        input.onchange = async () => {
            const file = input.files && input.files[0];
            if (!file) return;

            try {
                const ids = extractIds(await file.text());

                if (!ids.length) throw new Error('В файле нет публикаций.');
                if (!write(slot, ids)) throw new Error('Не удалось сохранить список в браузере.');

                recompare();

                note = `✅ Импортировано «${slot === 'guest' ? 'без входа' : 'со входом'}»: ${ids.length} ID`;

                render();

                if (read('guest') && read('auth')) openGallery('shadow');
            } catch (e) {
                note = '❌ ' + (e.message || 'Ошибка импорта');
                render();
                alert(note);
            }
        };

        input.click();
    }

    function exportDump(slot) {
        const ids = read(slot);

        if (!ids) {
            alert('Сначала импортируй или собери этот список.');
            return;
        }

        const blob = new Blob([
            JSON.stringify({
                type: 'nelli-red-eye-dump',
                version: 1,
                mode: slot,
                ids
            }, null, 2)
        ], { type: 'application/json' });

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');

        a.href = url;
        a.download = slot === 'guest' ? 'bez-vhoda.json' : 'so-vhodom.json';
        a.click();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    const importGuest = button('#0f766e');
    importGuest.textContent = '📂 Эталон из файла — БЕЗ ВХОДА';
    importGuest.onclick = () => importDump('guest');

    const importAuth = button('#0f766e');
    importAuth.textContent = '📂 Загрузить из файла — СО ВХОДОМ';
    importAuth.onclick = () => importDump('auth');

    const exportGuest = button('#315b70');
    exportGuest.textContent = '💾 Сохранить дамп «без входа»';
    exportGuest.onclick = () => exportDump('guest');

    const exportAuth = button('#315b70');
    exportAuth.textContent = '💾 Сохранить дамп «со входом»';
    exportAuth.onclick = () => exportDump('auth');

    panel.insertBefore(importGuest, info);
    panel.insertBefore(importAuth, info);
    panel.insertBefore(exportGuest, info);
    panel.insertBefore(exportAuth, info);

    main.onclick = async () => {
        if (busy) {
            stop = true;
            return;
        }

        busy = true;
        stop = false;
        note = '';
        main.textContent = '⏹ Остановить';

        const ids = await scan();

        busy = false;

        if (!ids || !ids.length) {
            note = '❌ Прервано или постов нет';
        } else {
            save(ids);
        }

        render();
    };

    reset.onclick = () => {
        if (busy) return;

        try {
            localStorage.removeItem('nelli_red_eye_v3:guest:' + page());
            localStorage.removeItem('nelli_red_eye_v3:auth:' + page());

            ['guest', 'auth', 'result', 'shadowArchive'].forEach(k => {
                localStorage.removeItem(key(k));
            });
        } catch (e) {}

        note = '';
        render();
    };

    const take = button('#1d4ed8');
    take.textContent = '📥 Взять загруженное';

    take.onclick = () => {
        if (busy) return;

        const ids = [...new Set(
            [...document.querySelectorAll('a[href*="/post/"]')]
                .filter(a => !a.closest('.nelli-cal'))
                .map(idOf)
                .filter(Boolean)
        )];

        if (ids.length) {
            save(ids);
        } else {
            note = '❌ Постов на странице нет';
        }

        render();
    };

    panel.insertBefore(take, info);

    function mark() {
        if (!active) {
            document.querySelectorAll('.nelli-vis').forEach(x => x.remove());
            return;
        }
        const result = (on && read('result')) || {};

        document.querySelectorAll('a[href*="/post/"]').forEach(postLink => {
            if (postLink.classList.contains('nelli-vis') || postLink.closest('.nelli-cal')) return;

            const id = idOf(postLink);
            const card = postLink.closest('article') || postLink;
            const status = result[id];

            let badge = card.querySelector('.nelli-vis');

            if (!status) {
                if (badge) badge.remove();
                return;
            }

            if (!badge) {
                badge = document.createElement('a');
                badge.className = 'nelli-vis';
                badge.style.cssText = 'position:absolute;bottom:8px;right:8px;z-index:100;font-size:26px;line-height:1.2;cursor:pointer;text-decoration:none;background:rgba(20,10,35,.72);border-radius:50%;padding:2px 5px;pointer-events:auto';

                if (getComputedStyle(card).position === 'static') {
                    card.style.position = 'relative';
                }

                card.appendChild(badge);
            }

            badge.href = norm(postLink.getAttribute('href'));
            badge.target = '_blank';
            badge.rel = 'noopener noreferrer';
            badge.title = `Открыть публикацию ${id} (${status})`;
            badge.textContent = status;
        });
    }

    // ===== Выключатель работы и очистка =====
    let active = true;
    try { active = localStorage.getItem('nelli_vis2:active') !== '0'; } catch (e) {}

    const master = button('#166534');
    panel.insertBefore(master, main);

    const power = document.createElement('button');
    power.type = 'button';
    power.style.cssText = 'position:fixed;right:64px;bottom:80px;z-index:2147483647;min-width:58px;height:40px;border-radius:20px;border:2px solid #8b5cf6;color:#fff;font:bold 12px sans-serif;cursor:pointer;padding:0 9px;pointer-events:auto';

    function paintPower() {
        master.textContent = active ? '⏻ Работа: ВКЛ' : '⏻ Работа: ВЫКЛ';
        power.textContent = active ? 'ВКЛ' : 'ВЫКЛ';
        master.style.background = power.style.background = active ? '#166534' : '#9f1239';
    }

    function setActive(value) {
        active = value;
        try { localStorage.setItem('nelli_vis2:active', active ? '1' : '0'); } catch (e) {}
        if (!active) stop = true;
        note = active ? '☀️ Скрипт включён.' : '🌙 Скрипт выключен.';
        paintPower();
        mark();
        render();
    }

    // Ловим нажатие на свёрнутые кнопки раньше, чем его перехватит сайт
    const press = e => {
        const b = e.target.closest && e.target.closest('button');
        if (!b || !(panel.contains(b) || b === power || b === bubble || b.closest('.nelli-cal'))) return;
        // detail === 0 у click означает клавиатуру
        const act = e.type === 'pointerdown' ? e.button === 0 : e.detail === 0;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!act || b.disabled) return;
        if (b === power || b === master) setActive(!active);
        else if (b === bubble) { setFolded(false); render(); }
        else if (!active && panel.contains(b) && b !== fold) { note = '🌙 Сначала включите работу.'; render(); }
        else if (b.onclick) b.onclick();
    };
    ['pointerdown', 'click'].forEach(type => window.addEventListener(type, press, true));

    master.onclick = () => setActive(!active);
    paintPower();

    panel.style.maxHeight = 'calc(100vh - 100px)';
    panel.style.overflowY = 'auto';

    const cleanBtn = button('#475569');
    cleanBtn.textContent = '🧹 Очистка данных';
    panel.insertBefore(cleanBtn, info);
    cleanBtn.onclick = () => {
        if (busy) return;
        if (!confirm('Удалить все сохранённые данные этой программы (списки, сравнение, архив, собранные посты)? Настройки останутся.')) return;
        const kinds = /^nelli_vis2:(guest|auth|result|shadowArchive|posts|first):|^nelli_red_eye_v3:(guest|auth|result|posts):/;
        Object.keys(localStorage).filter(k => kinds.test(k)).forEach(k => localStorage.removeItem(k));
        found.clear();
        note = '🧹 Данные очищены.';
        mark();
        render();
    };

    [panel, bubble, power].forEach(e => e.setAttribute('translate', 'no'));

    let last = '';

    function tick() {
        if (!panel.isConnected) document.documentElement.appendChild(panel);
        if (!bubble.isConnected) document.documentElement.appendChild(bubble);
        if (!power.isConnected) document.documentElement.appendChild(power);
        power.style.display = 'none';

        mark();

        if (!busy && last !== page()) {
            last = page();
            note = '';
            render();
        }
    }

    tick();
    setInterval(tick, 1000);
})();
