
// ==UserScript==
// @name         NELLI RED EYE v3.2
// @namespace    http://scriptcat.org/
// @version      3.2
// @description  Последовательный сбор ленты и сравнение видимости публикаций
// @author       NELLI STUDIO
// @match        https://shedevrum.ai/*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function () {
    'use strict';

    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const page = () => location.pathname.replace(/\/+$/, '') || '/';
    const key = kind => 'nelli_vis2:' + kind + ':' + page();
    const read = kind => {
        try { return JSON.parse(localStorage.getItem(key(kind))); }
        catch (e) { return null; }
    };
    const write = (kind, v) => {
        try {
            localStorage.setItem(key(kind), JSON.stringify(v));
            return true;
        } catch (e) { return false; }
    };
    const idOf = a => {
        const m = (a.getAttribute('href') || '').match(/\/post\/([\w-]+)/);
        return m ? m[1] : null;
    };

    let busy = false, stop = false, note = '';

    const panel = document.createElement('div');
    panel.style.cssText =
        'position:fixed;right:12px;bottom:80px;z-index:2147483647;width:240px;background:#160b26;color:#fff;border:2px solid #8b5cf6;border-radius:12px;padding:10px;font:13px/1.4 sans-serif';

    const button = color => {
        const b = document.createElement('button');
        b.style.cssText =
            `display:block;width:100%;margin-bottom:6px;padding:8px;border:0;border-radius:8px;cursor:pointer;color:#fff;background:${color}`;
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
    try {
        on = localStorage.getItem('nelli_vis2:off') !== '1';
    } catch (e) {}

    const label = () => {
        toggle.textContent = on ? '👁 Значки: ВКЛ' : '🚫 Значки: ВЫКЛ';
    };

    toggle.onclick = () => {
        on = !on;
        try {
            localStorage.setItem('nelli_vis2:off', on ? '0' : '1');
        } catch (e) {}
        label();
        mark();
    };
    label();

    const bubble = document.createElement('button');
    bubble.textContent = '👁';
    bubble.title = 'Проверка видимости';
    bubble.style.cssText =
        'position:fixed;right:12px;bottom:80px;z-index:2147483647;width:40px;height:40px;border-radius:50%;border:2px solid #8b5cf6;background:#160b26;color:#fff;font-size:20px;cursor:pointer;padding:0';

    const fold = button('#4b5563');
    fold.textContent = '➖ Свернуть';
    panel.insertBefore(fold, main);

    let folded = true;
    try {
        folded = localStorage.getItem('nelli_vis2:folded') !== '0';
    } catch (e) {}

    const show = () => {
        panel.style.display = folded ? 'none' : 'block';
        bubble.style.display = folded ? 'block' : 'none';
    };

    const setFolded = v => {
        folded = v;
        try {
            localStorage.setItem('nelli_vis2:folded', v ? '1' : '0');
        } catch (e) {}
        show();
    };

    fold.onclick = () => setFolded(true);
    bubble.onclick = () => setFolded(false);
    show();

    function render() {
        if (busy) return;

        const first = read('first');
        const result = read('result');

        main.textContent = first
            ? '👁 Собрать список 2 и сравнить'
            : '🔍 Собрать список 1';

        let text = first
            ? `Список 1: ${first.length} постов.`
            : 'Списков пока нет.';

        if (result) {
            const n = s =>
                Object.values(result).filter(v => v === s).length;

            text +=
                `\n🟢 В обоих: ${n('🟢')}` +
                `\n👁 Только со входом: ${n('👁')}` +
                `\n🟡 Только без входа: ${n('🟡')}` +
                `\n⚪ Дальше гостевой ленты: ${n('⚪')}`;
        }

        info.textContent =
            `${text}${note ? '\n' + note : ''}\nv3.2 • ${page()}`;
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

            if (!found.has(href) ||
                (src && !src.startsWith('data:'))) {
                found.set(href, src);
            }
        });
    }

    function dateOf(href) {
        const h = ((href.match(/\/post\/([\w-]+)/) || [])[1] || '')
            .replace(/-/g, '').toLowerCase();

        if (!/^[0-9a-f]{32}$/.test(h) || h[12] !== '1') {
            return null;
        }

        const t = BigInt(
            '0x' + h.slice(13, 16) +
            h.slice(8, 12) + h.slice(0, 8)
        );

        const d = new Date(
            Number((t - 122192928000000000n) / 10000n)
        );

        return d.getFullYear() >= 2020 &&
            d.getFullYear() <= 2100 ? d : null;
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

    const control =
        'padding:8px 12px;border:0;border-radius:8px;background:#7c3aed;color:#fff;cursor:pointer';

    let calendar = null;

    function openCalendar() {
        if (calendar) calendar.remove();

        const posts = unique(read('posts') || []);

        calendar = el(
            'div',
            'position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#160b26;color:#fff;padding:16px;font:14px sans-serif'
        );
        calendar.className = 'nelli-cal';

        const bar = el(
            'div',
            'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px'
        );
        const year = el('select', control);
        const month = el('select', control);
        const collect = el('button', control, '🔄 Собрать посты');
        const close = el('button', control, '✖ Закрыть');
        const count = el('span', '');
        const grid = el(
            'div',
            'display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px'
        );

        const dated = posts.map(([href, src]) => ({
            href, src, date: dateOf(href)
        }));

        year.add(new Option('Все годы', ''));
        [...new Set(
            dated.filter(p => p.date).map(p => p.date.getFullYear())
        )].sort((a, b) => b - a).forEach(y => {
            year.add(new Option(y, y));
        });

        month.add(new Option('Все месяцы', ''));
        MONTHS.forEach((m, i) => {
            month.add(new Option(m, i));
        });

        function draw() {
            const list = dated.filter(p =>
                (!year.value ||
                    (p.date && p.date.getFullYear() === +year.value)) &&
                (!month.value ||
                    (p.date && p.date.getMonth() === +month.value))
            ).sort((a, b) => (b.date || 0) - (a.date || 0));

            count.textContent = posts.length
                ? `Найдено: ${list.length} из ${posts.length}`
                : 'Сначала нажмите «Собрать посты»';

            grid.textContent = '';

            list.forEach(p => {
                const a = el(
                    'a',
                    'color:#c4b5fd;text-decoration:none;text-align:center'
                );
                a.href = p.href;
                a.target = '_blank';

                if (p.src) {
                    const img = el(
                        'img',
                        'width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:10px'
                    );
                    img.loading = 'lazy';
                    img.src = p.src;
                    a.appendChild(img);
                }

                a.appendChild(el(
                    'div',
                    '',
                    p.date
                        ? p.date.toLocaleDateString('ru-RU')
                        : 'без даты'
                ));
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
                const all = unique([
                    ...(read('posts') || []),
                    ...found
                ]);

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
    // Последовательное сканирование всей доступной ленты
    async function scan() {
        const ids = new Set();
        const start = page();
        found.clear();

        const collect = () => {
            remember();
            document.querySelectorAll('a[href*="/post/"]').forEach(a => {
                if (!a.closest('.nelli-cal')) {
                    const id = idOf(a);
                    if (id) ids.add(id);
                }
            });
        };

        window.scrollTo(0, 0);
        await sleep(1200);
        collect();

        let stable = 0;
        let previousHeight = 0;
        let previousCount = ids.size;
        let steps = 0;

        while (stable < 10 && !stop && page() === start) {
            const height = document.documentElement.scrollHeight;
            const maxScroll = Math.max(0, height - window.innerHeight);
            const current = window.scrollY;
            const step = Math.max(400, window.innerHeight * 0.75);

            if (current < maxScroll - 5) {
                window.scrollTo(0, Math.min(current + step, maxScroll));
                await sleep(1100);
            } else {
                window.scrollTo(0, maxScroll);
                await sleep(1600);
            }

            collect();
            steps++;

            const newHeight = document.documentElement.scrollHeight;
            const atBottom =
                window.scrollY + window.innerHeight >= newHeight - 10;

            if (atBottom &&
                ids.size === previousCount &&
                newHeight === previousHeight) {
                stable++;
            } else {
                stable = 0;
            }

            previousCount = ids.size;
            previousHeight = newHeight;

            info.textContent =
                `🔍 Сканирование...\n` +
                `Найдено: ${ids.size}\n` +
                `Проходов: ${steps}\n` +
                `Проверка конца ленты: ${stable}/10`;

            if (steps % 10 === 0) await sleep(1000);
        }

        if (stop || page() !== start) return null;

        collect();

        note = `✅ Обход завершён. Найдено ${ids.size} уникальных постов. ` +
            `Контрольных проходов: ${stable}.`;

        return [...ids];
    }

    // Первым списком является гостевая лента,
    // вторым — авторизованная.
    function compare(guestList, fullList) {
        const guest = new Set(guestList);
        const full = new Set(fullList);
        const result = {};

        fullList.forEach(id => {
            result[id] = guest.has(id) ? '🟢' : '👁';
        });

        guestList.forEach(id => {
            if (!full.has(id)) result[id] = '🟡';
        });

        return result;
    }

    // Запуск двух последовательных сканирований
    main.onclick = async () => {
        if (busy) {
            stop = true;
            main.textContent = '⏳ Остановка...';
            return;
        }

        busy = true;
        stop = false;
        note = '';
        main.textContent = '⏹ Остановить сканирование';

        const first = read('first');
        const ids = await scan();

        busy = false;

        if (!ids || !ids.length) {
            note = '❌ Сканирование прервано или публикации не найдены.';
        } else if (!first) {
            if (write('first', ids)) {
                note = `✅ Первый список сохранён: ${ids.length} публикаций.`;
            } else {
                note = '❌ Не удалось сохранить список.';
            }
        } else {
            if (write('result', compare(first, ids))) {
                note = `✅ Сравнение завершено: ${first.length} и ${ids.length} публикаций.`;
            } else {
                note = '❌ Не удалось сохранить результат.';
            }
        }

        render();
    };

    // Сброс результатов
    reset.onclick = () => {
        if (busy) return;

        try {
            ['first', 'result'].forEach(k => {
                localStorage.removeItem(key(k));
            });
        } catch (e) {}

        note = '';
        render();
        mark();
    };

    // Отображение глазков на карточках
    function mark() {
        const result = (on && read('result')) || {};

        document.querySelectorAll('a[href*="/post/"]').forEach(a => {
            if (a.closest('.nelli-cal')) return;

            const card = a.closest('article') || a;
            const status = result[idOf(a)];
            let badge = card.querySelector('.nelli-vis');

            if (!status) {
                if (badge) badge.remove();
                return;
            }

            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'nelli-vis';
                badge.style.cssText =
                    'position:absolute;bottom:8px;right:8px;z-index:50;font-size:26px;pointer-events:none';

                if (getComputedStyle(card).position === 'static') {
                    card.style.position = 'relative';
                }

                card.appendChild(badge);
            }

            badge.textContent = status;
        });
    }

    // Поддержка динамической ленты
    let last = '';

    function tick() {
        if (!panel.isConnected) {
            document.documentElement.appendChild(panel);
        }

        if (!bubble.isConnected) {
            document.documentElement.appendChild(bubble);
        }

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

