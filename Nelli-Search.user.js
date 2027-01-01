// ==UserScript==
// @name         Шедеврум — Проверка видимости аккаунта
// @namespace    http://scriptcat.org/
// @version      1.2
// @description  Шаг 1 без входа, шаг 2 со входом: показывает, какие посты видны только вам
// @author       Junia
// @match        https://shedevrum.ai/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    const PREFIX = 'nelli_vischeck:';
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const page = () => location.pathname.replace(/\/+$/, '') || '/';
    let busy = false, stop = false, result = null, resultPage = '';

    const load = () => {
        try { return JSON.parse(localStorage.getItem(PREFIX + page())); }
        catch (e) { return null; }
    };

    const idOf = a => (a.getAttribute('href').match(/\/post\/(\w+)/) || [])[1];

    // Листает до тех пор, пока 6 раз подряд не появится ничего нового
    async function scan() {
        const ids = new Set();
        const start = page();
        let idle = 0;
        window.scrollTo(0, 0);
        await sleep(1000);
        while (idle < 6 && !stop && page() === start) {
            const before = ids.size;
            document.querySelectorAll('a[href*="/post/"]').forEach(a => idOf(a) && ids.add(idOf(a)));
            window.scrollBy(0, window.innerHeight * 0.8);
            await sleep(1200);
            const bottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 50;
            idle = ids.size === before && bottom ? idle + 1 : 0;
            info.textContent = `Листаю… найдено ${ids.size}`;
        }
        return stop || page() !== start ? null : [...ids];
    }

    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483647';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
        div{width:230px;background:#160b26;color:#fff;border:1px solid #8b5cf6;border-radius:12px;padding:10px;font:13px sans-serif}
        button{width:100%;margin-bottom:6px;padding:8px;border:0;border-radius:8px;cursor:pointer;background:#7c3aed;color:#fff}
        .r{background:#3b2a55}p{margin:0;white-space:pre-line}
    </style><div><button class="m"></button><button class="r">🗑 Начать заново</button><p></p></div>`;
    document.body.appendChild(host);
    const main = root.querySelector('.m');
    const reset = root.querySelector('.r');
    const info = root.querySelector('p');

    function render() {
        if (busy) return;
        const base = load();
        main.textContent = base ? '👁 Шаг 2: я ВОШЛА, сравнить' : '🔍 Шаг 1: я ВЫШЛА, сканировать';
        info.textContent = base
            ? `Без входа сохранено: ${base.length}. Войдите в аккаунт на этой же странице.`
            : 'Сначала выйдите из аккаунта.';
        if (result && resultPage === page()) {
            const n = s => Object.values(result).filter(v => v === s).length;
            info.textContent = `🟢 Публичные: ${n('🟢')}\n👁 Только со входом: ${n('👁')}\n🟡 Только без входа: ${n('🟡')}\n⚪ Дальше гостевой ленты: ${n('⚪')}`;
        }
    }

    main.onclick = async () => {
        if (busy) { stop = true; return; }
        busy = true; stop = false; result = null;
        const base = load(), start = page();
        main.textContent = '⏹ Остановить';
        const ids = await scan();
        busy = false;
        if (!ids || !ids.length) {
            render();
            info.textContent = 'Скан прерван или постов нет. Ничего не сохранено.';
            return;
        }
        if (!base) {
            try { localStorage.setItem(PREFIX + start, JSON.stringify(ids)); }
            catch (e) { info.textContent = '❌ Не хватает места в памяти браузера'; return; }
        } else {
            // Большой список считаем сканом со входом, маленький гостевым: порядок шагов не важен
            const [guest, full] = base.length <= ids.length ? [base, ids] : [ids, base];
            const open = new Set(guest), mine = new Set(full);
            // Сравниваем только участок ленты, до которого пускают гостя
            const edge = full.reduce((m, id, i) => open.has(id) ? i : m, -1);
            result = {};
            full.forEach((id, i) => result[id] = open.has(id) ? '🟢' : i < edge ? '👁' : '⚪');
            guest.forEach(id => { if (!mine.has(id)) result[id] = '🟡'; });
            resultPage = start;
        }
        render();
    };

    reset.onclick = () => {
        if (busy) return;
        localStorage.removeItem(PREFIX + page());
        result = null;
        render();
    };

    function mark() {
        document.querySelectorAll('a[href*="/post/"]').forEach(a => {
            const card = a.closest('article') || a.parentElement;
            const status = result && resultPage === page() ? result[idOf(a)] : '';
            let el = card.querySelector('.nelli-vis');
            if (!status) { if (el) el.remove(); return; }
            if (!el) {
                el = document.createElement('span');
                el.className = 'nelli-vis';
                el.style.cssText = 'position:absolute;top:8px;left:8px;z-index:50;font-size:24px;pointer-events:none';
                if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
                card.appendChild(el);
            }
            if (el.textContent !== status) el.textContent = status;
        });
    }

    let last = page();
    setInterval(() => {
        if (!host.isConnected && document.body) document.body.appendChild(host);
        mark();
        if (!busy && last !== page()) { last = page(); render(); }
    }, 1000);
    render();
})();
