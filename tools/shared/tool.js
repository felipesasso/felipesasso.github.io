/* Page shell and small helpers shared by the newer tools.

   Text: English is the element text and Portuguese is its data-pt attribute
   (data-pt-placeholder / data-pt-label for those attributes). Text built in
   JavaScript uses Tool.L('English', 'Português'). Each app.js ends with
   Tool.start(render); render runs once and again when the language changes. */

(function () {
    'use strict';

    const root = document.documentElement;
    const $ = (id) => document.getElementById(id);

    function load(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }
    function save(key, value) {
        try { localStorage.setItem(key, value); } catch (e) { /* storage blocked: not remembered */ }
    }

    const Tool = { lang: 'en', $ };

    Tool.L = (en, pt) => (Tool.lang === 'pt' ? pt : en);
    Tool.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    Tool.num = (v, digits = 0) =>
        v.toLocaleString(Tool.lang === 'pt' ? 'pt-BR' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    Tool.pct = (share, digits = 0) => `${Tool.num(share * 100, digits)}%`;

    /* Deterministic random numbers (mulberry32), so a redraw shows the same run. */
    Tool.rng = function (seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    };

    /* Runs fn when any listed control changes. */
    Tool.watch = function (ids, fn) {
        ids.forEach((id) => $(id).addEventListener('input', fn));
    };

    Tool.stats = function (el, items) {
        el.innerHTML = items
            .map((s) => `<div class="t-stat"><dt>${Tool.esc(s.label)}</dt><dd>${Tool.esc(s.value)}${s.note ? `<small>${Tool.esc(s.note)}</small>` : ''}</dd></div>`)
            .join('');
    };

    Tool.copy = function (button, getText) {
        button.addEventListener('click', async () => {
            let ok = true;
            try { await navigator.clipboard.writeText(getText()); } catch (e) { ok = false; }
            const old = button.textContent;
            button.textContent = ok ? Tool.L('Copied', 'Copiado') : Tool.L('Copy failed', 'Falha ao copiar');
            setTimeout(() => { button.textContent = old; }, 1500);
        });
    };

    /* ── line chart ────────────────────────────────────────────────────────
       Tool.lineChart(el, {
           label,                      accessible name
           x: [..], xName, xFormat,    one value per point
           series: [{ name, color: 1-5 or 'ref', values, band: {lo, hi} }],
           refs: [{ value, label }],   dashed horizontal lines
           shades: [{ from, to, label }]  x-index ranges
           mark: { index, label },     a vertical marker
           yMin, yMax, yFormat, height })
       Hover, touch or the arrow keys read values; a table holds them all. */
    const charts = new Map();
    const resizer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((entries) => {
        entries.forEach((en) => {
            const c = charts.get(en.target);
            if (c && Math.abs(c.width - en.contentRect.width) > 1) draw(en.target, c.opts);
        });
    });

    function niceStep(range, count) {
        const raw = range / count || 1;
        const mag = 10 ** Math.floor(Math.log10(raw));
        return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * 0.999);
    }

    const stroke = (s) => (s.color === 'ref' ? 'var(--text-secondary)' : `var(--series-${s.color})`);

    Tool.lineChart = function (el, opts) {
        el.classList.add('t-chart');
        draw(el, opts);
        if (resizer) resizer.observe(el);
    };

    function draw(el, o) {
        const wasOpen = el.querySelector('details')?.open;
        const width = Math.max(260, el.clientWidth);
        charts.set(el, { opts: o, width: el.clientWidth });
        const height = o.height || 230;
        const n = o.x.length;
        const yf = o.yFormat || ((v) => Tool.num(v));
        const xf = o.xFormat || String;

        const all = o.series.flatMap((s) => (s.band ? [...s.band.lo, ...s.band.hi] : s.values)).concat((o.refs || []).map((r) => r.value)).filter((v) => v !== null);
        let lo = o.yMin !== undefined ? o.yMin : Math.min(...all);
        let hi = o.yMax !== undefined ? o.yMax : Math.max(...all);
        if (hi <= lo) hi = lo + 1;
        const step = niceStep(hi - lo, 4);
        lo = Math.floor(lo / step + 1e-9) * step;
        hi = Math.ceil(hi / step - 1e-9) * step;
        const ticks = [];
        for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.abs(v) < step / 1e6 ? 0 : v);

        const left = Math.max(...ticks.map((t) => yf(t).length)) * 6.2 + 10;
        const m = { t: 16, r: 14, b: 38, l: left };
        const X = (i) => m.l + (n === 1 ? 0.5 : i / (n - 1)) * (width - m.l - m.r);
        const Y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (height - m.t - m.b);
        const path = (vals) => {
            let d = '';
            let pen = false;
            vals.forEach((v, i) => {
                if (v === null) { pen = false; return; }
                d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`;
                pen = true;
            });
            return d;
        };

        let svg = '';
        (o.shades || []).forEach((s) => {
            svg += `<rect class="shade" x="${X(s.from)}" y="${m.t}" width="${X(s.to) - X(s.from)}" height="${height - m.t - m.b}"/>`;
            svg += `<text x="${(X(s.from) + X(s.to)) / 2}" y="${m.t - 5}" text-anchor="middle">${Tool.esc(s.label)}</text>`;
        });
        ticks.forEach((t) => {
            svg += `<line class="grid" x1="${m.l}" x2="${width - m.r}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${m.l - 8}" y="${Y(t) + 4}" text-anchor="end">${Tool.esc(yf(t))}</text>`;
        });
        const xCount = Math.min(n - 1, Math.max(2, Math.floor((width - m.l) / 90)));
        const xStep = Math.max(1, Math.round(niceStep(n - 1 || 1, xCount)));
        const first = xStep > 1 && Number(o.x[0]) === 1 ? xStep - 1 : 0;
        for (let i = first; i < n; i += xStep) svg += `<text x="${X(i)}" y="${height - m.b + 16}" text-anchor="middle">${Tool.esc(xf(o.x[i]))}</text>`;
        svg += `<text x="${(m.l + width - m.r) / 2}" y="${height - 4}" text-anchor="middle">${Tool.esc(o.xName)}</text>`;
        (o.refs || []).forEach((r) => {
            svg += `<line class="ref" x1="${m.l}" x2="${width - m.r}" y1="${Y(r.value)}" y2="${Y(r.value)}"/>`;
        });
        o.series.forEach((s) => {
            if (s.band) {
                const fwd = s.band.hi.map((v, i) => `${X(i).toFixed(1)} ${Y(Math.min(hi, v)).toFixed(1)}`);
                const back = s.band.lo.map((v, i) => `${X(i).toFixed(1)} ${Y(Math.max(lo, v)).toFixed(1)}`).reverse();
                svg += `<path d="M${fwd.join('L')}L${back.join('L')}Z" fill="${stroke(s)}" opacity="0.14"/>`;
            }
            svg += `<path class="line" d="${path(s.values)}" stroke="${stroke(s)}"${s.color === 'ref' ? ' stroke-dasharray="2 5"' : ''}/>`;
        });
        (o.refs || []).forEach((r) => {
            svg += `<text x="${width - m.r}" y="${Y(r.value) - 6}" text-anchor="end">${Tool.esc(r.label)}</text>`;
        });
        if (o.mark) {
            svg += `<line class="cross" x1="${X(o.mark.index)}" x2="${X(o.mark.index)}" y1="${m.t}" y2="${height - m.b}"/>`;
            if (o.mark.label) {
                const right = X(o.mark.index) > width / 2;
                svg += `<text x="${X(o.mark.index) + (right ? -6 : 6)}" y="${height - m.b - 6}" text-anchor="${right ? 'end' : 'start'}">${Tool.esc(o.mark.label)}</text>`;
            }
        }

        const legend = o.series.length > 1
            ? `<ul class="t-legend">${o.series.map((s) => `<li><span class="t-key${s.color === 'ref' ? ' dashed' : ''}" style="border-color:${stroke(s)}"></span>${Tool.esc(s.name)}</li>`).join('')}</ul>`
            : '';
        const cell = (v) => (v === null ? '–' : yf(v));
        const table = `<table class="t-table"><thead><tr><th>${Tool.esc(o.xName)}</th>${o.series.map((s) => `<th class="num">${Tool.esc(s.name)}</th>`).join('')}</tr></thead><tbody>${o.x
            .map((x, i) => `<tr><td>${Tool.esc(xf(x))}</td>${o.series.map((s) => `<td class="num">${Tool.esc(cell(s.values[i]))}</td>`).join('')}</tr>`)
            .join('')}</tbody></table>`;

        el.innerHTML = `${legend}<div style="position:relative">
            <svg viewBox="0 0 ${width} ${height}" height="${height}" role="img" tabindex="0" aria-label="${Tool.esc(o.label)}">${svg}<g class="hover"></g></svg>
            <div class="t-tip" hidden></div></div>
            <details class="t-details"${wasOpen ? ' open' : ''}><summary>${Tool.L('Show data table', 'Mostrar tabela de dados')}</summary><div class="t-scroll" tabindex="0">${table}</div></details>`;

        const svgEl = el.querySelector('svg');
        const hover = svgEl.querySelector('.hover');
        const tip = el.querySelector('.t-tip');
        let at = -1;
        function show(i) {
            at = Math.max(0, Math.min(n - 1, i));
            hover.innerHTML = `<line class="cross" x1="${X(at)}" x2="${X(at)}" y1="${m.t}" y2="${height - m.b}"/>${o.series
                .filter((s) => s.values[at] !== null)
                .map((s) => `<circle class="dot" cx="${X(at)}" cy="${Y(s.values[at])}" r="4.5" fill="${stroke(s)}"/>`)
                .join('')}`;
            tip.innerHTML = `<div>${Tool.esc(o.xName)}: ${Tool.esc(xf(o.x[at]))}</div>${o.series
                .map((s) => `<div class="t-tip-row"><span class="t-key" style="border-color:${stroke(s)}"></span><b>${Tool.esc(cell(s.values[at]))}</b>${Tool.esc(s.name)}</div>`)
                .join('')}${o.tipExtra ? `<div class="t-tip-row">${Tool.esc(o.tipExtra(at))}</div>` : ''}`;
            tip.hidden = false;
            place(tip, X(at), m.t + 6, width);
        }
        function hide() { at = -1; hover.innerHTML = ''; tip.hidden = true; }
        const pointer = (e) => {
            const r = svgEl.getBoundingClientRect();
            const px = ((e.clientX - r.left) / r.width) * width;
            show(Math.round(((px - m.l) / (width - m.l - m.r)) * (n - 1)));
        };
        svgEl.addEventListener('pointermove', pointer);
        svgEl.addEventListener('pointerdown', pointer);
        svgEl.addEventListener('pointerleave', hide);
        svgEl.addEventListener('blur', hide);
        svgEl.addEventListener('keydown', (e) => {
            const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
            if (d) { e.preventDefault(); show(at < 0 ? (d > 0 ? 0 : n - 1) : at + d); }
            if (e.key === 'Escape') hide();
        });
    }

    /* Puts a tooltip beside x, on whichever side has room. */
    function place(tip, x, y, width) {
        const w = tip.offsetWidth;
        tip.style.left = `${Math.max(0, x + 12 + w > width ? x - 12 - w : x + 12)}px`;
        tip.style.top = `${y}px`;
    }
    Tool.placeTip = place;

    /* ── language and theme ─────────────────────────────────────────────── */
    let texts = [];
    let render = () => {};

    function setLanguage(lang) {
        Tool.lang = lang;
        texts.forEach((t) => {
            if (t.attr) t.el.setAttribute(t.attr, t[lang]);
            else t.el.textContent = t[lang];
        });
        root.lang = lang === 'pt' ? 'pt-BR' : 'en';
        document.title = `${document.querySelector('h1').textContent} - Felipe Sasso`;
        ['en', 'pt'].forEach((code) => {
            $(`lang-${code}`).classList.toggle('active', code === lang);
            $(`lang-${code}`).setAttribute('aria-pressed', String(code === lang));
        });
        render();
    }

    function setTheme(dark) {
        root.classList.toggle('dark', dark);
        $('icon-moon').classList.toggle('hidden', dark);
        $('icon-sun').classList.toggle('hidden', !dark);
        $('theme-toggle').setAttribute('aria-pressed', String(dark));
    }

    Tool.start = function (fn) {
        render = fn;
        texts = [...document.querySelectorAll('[data-pt]')].map((el) => ({ el, en: el.textContent.trim(), pt: el.dataset.pt }));
        [['data-pt-placeholder', 'placeholder'], ['data-pt-label', 'aria-label']].forEach(([from, attr]) => {
            document.querySelectorAll(`[${from}]`).forEach((el) => texts.push({ el, attr, en: el.getAttribute(attr), pt: el.getAttribute(from) }));
        });
        const saved = load('language');
        const pt = saved ? saved === 'pt' : (navigator.language || '').toLowerCase().startsWith('pt');
        ['en', 'pt'].forEach((code) => {
            $(`lang-${code}`).addEventListener('click', () => { save('language', code); setLanguage(code); });
        });
        setTheme(root.classList.contains('dark'));
        $('theme-toggle').addEventListener('click', () => {
            const dark = !root.classList.contains('dark');
            save('theme', dark ? 'dark' : 'light');
            setTheme(dark);
        });
        $('currentYear').textContent = new Date().getFullYear();
        setLanguage(pt ? 'pt' : 'en');
    };

    window.Tool = Tool;
})();
