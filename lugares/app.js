/* Página /lugares: continentes → mapa do continente → mapa do país com pins.
   Rotas: #  |  #eu  |  #eu/ENG                                              */
(function () {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const ZMAX = 40;
    const HOME_VIEW = { z: 1, cx: 500, cy: 350 };
    const VISITED = '#2a6fd6';
    const UNVISITED = '#cfc9bc';

    const view = document.getElementById('view');
    const crumbs = document.getElementById('crumbs');
    const dialog = document.getElementById('place-dialog');

    let continents = [];
    let places = [];
    const countryMaps = new Map();
    let renderId = 0;
    let cleanup = () => {};

    /* ── Utilidades ─────────────────────────────────────────────────────── */
    function el(tag, attrs, ...children) {
        const node = tag.startsWith('svg:')
            ? document.createElementNS(SVG_NS, tag.slice(4))
            : document.createElement(tag);
        Object.entries(attrs || {}).forEach(([key, value]) => {
            if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
            else if (value !== false && value != null) node.setAttribute(key, value);
        });
        node.append(...children.filter((c) => c != null));
        return node;
    }

    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const placesIn = (code) => places.filter((p) => p.country === code);
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

    function clampView(v) {
        const z = clamp(v.z, 1, ZMAX);
        return {
            z,
            cx: clamp(v.cx, 500 / z, 1000 - 500 / z),
            cy: clamp(v.cy, 350 / z, 700 - 350 / z),
        };
    }

    /* A mesma projeção usada em build_maps.py */
    function project(pr, lon, lat) {
        const r = Math.PI / 180;
        const l = (lon - pr.lon0) * r;
        const f = lat * r;
        const f0 = pr.lat0 * r;
        const k = Math.sqrt(
            2 / (1 + Math.sin(f0) * Math.sin(f) + Math.cos(f0) * Math.cos(f) * Math.cos(l))
        );
        return {
            x: pr.tx + pr.s * k * Math.cos(f) * Math.sin(l),
            y:
                pr.ty -
                pr.s * k * (Math.cos(f0) * Math.sin(f) - Math.sin(f0) * Math.cos(f) * Math.cos(l)),
        };
    }

    function mapsUrl(place, countryName) {
        if (place.mapsUrl && place.mapsUrl.startsWith('https://')) return place.mapsUrl;
        const query = place.query || [place.name, place.region, countryName].join(', ');
        return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
    }

    async function getJson(url) {
        const response = await fetch(url, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`${url}: ${response.status}`);
        return response.json();
    }

    function setCrumbs(continent, countryName) {
        crumbs.replaceChildren();
        crumbs.hidden = !continent;
        if (!continent) return;
        const separator = () => el('span', { 'aria-hidden': 'true' }, '/');
        crumbs.append(el('a', { class: 'pf-link', href: '#' }, 'Continentes'), separator());
        if (!countryName) {
            crumbs.append(el('span', { 'aria-current': 'page' }, continent.name));
            return;
        }
        crumbs.append(
            el('a', { class: 'pf-link', href: `#${continent.id}` }, continent.name),
            separator(),
            el('span', { 'aria-current': 'page' }, countryName)
        );
    }

    /* ── Continentes ────────────────────────────────────────────────────── */
    function renderHome() {
        setCrumbs(null);
        const cards = continents.map((continent) => {
            const visited = continent.countries.filter((c) => placesIn(c.id).length);
            const total = visited.reduce((n, c) => n + placesIn(c.id).length, 0);
            const summary = visited.length
                ? `${plural(visited.length, 'país visitado', 'países visitados')} · ${plural(total, 'lugar', 'lugares')}`
                : 'Nenhum país adicionado';
            return el(
                'a',
                { class: 'pl-card pl-continent', href: `#${continent.id}` },
                el(
                    'svg:svg',
                    { viewBox: '0 0 1000 700', 'aria-hidden': 'true' },
                    el('svg:path', {
                        d: continent.silhouette,
                        fill: visited.length ? VISITED : UNVISITED,
                    })
                ),
                el('strong', null, continent.name),
                el('span', { class: 'pl-muted' }, summary)
            );
        });
        view.replaceChildren(
            el(
                'p',
                { class: 'pl-intro' },
                'Os lugares de que mais gostei entre os que já visitei. Escolha um continente.'
            ),
            el('div', { class: 'pl-continents' }, ...cards)
        );
    }

    /* ── Mapa do continente ─────────────────────────────────────────────── */
    function renderContinent(continent) {
        setCrumbs(continent);
        const tooltip = el('div', { class: 'pl-tooltip', hidden: '' });
        const svg = el(
            'svg:svg',
            { viewBox: '0 0 1000 700', role: 'img', 'aria-label': `Mapa: ${continent.name}` },
            el('svg:path', { class: 'pl-context', d: continent.context })
        );
        const map = el('div', { class: 'pl-map' }, svg, tooltip);

        continent.countries.forEach((country) => {
            const count = placesIn(country.id).length;
            const label = count
                ? `${country.name} · ${plural(count, 'lugar', 'lugares')}`
                : `${country.name} · ainda não visitado`;
            svg.append(
                el('svg:path', {
                    class: count ? 'pl-country is-visited' : 'pl-country',
                    d: country.d,
                    'data-code': country.id,
                    onclick: () => {
                        if (count) location.hash = `${continent.id}/${country.id}`;
                    },
                    onpointermove: (e) => {
                        const box = map.getBoundingClientRect();
                        tooltip.textContent = label;
                        tooltip.hidden = false;
                        const half = tooltip.offsetWidth / 2;
                        tooltip.style.left = `${clamp(e.clientX - box.left, half, box.width - half)}px`;
                        tooltip.style.top = `${e.clientY - box.top}px`;
                        tooltip.style.transform = 'translate(-50%, -140%)';
                    },
                    onpointerleave: () => {
                        tooltip.hidden = true;
                    },
                })
            );
        });

        const visited = continent.countries.filter((c) => placesIn(c.id).length);
        const legend = el(
            'div',
            { class: 'pl-legend' },
            el('span', null, el('i', { style: `background:${VISITED}` }), 'Visitado'),
            el('span', null, el('i', { style: `background:${UNVISITED}` }), 'Ainda não')
        );
        const list = visited.length
            ? el(
                  'div',
                  { class: 'pl-chips' },
                  ...visited.map((c) =>
                      el(
                          'a',
                          { class: 'pf-chip', href: `#${continent.id}/${c.id}` },
                          el('strong', null, c.name),
                          plural(placesIn(c.id).length, 'lugar', 'lugares')
                      )
                  )
              )
            : el('p', { class: 'pl-intro' }, 'Nenhum país adicionado neste continente.');

        view.replaceChildren(el('h2', null, continent.name), map, legend, list);
    }

    /* ── Mapa do país ───────────────────────────────────────────────────── */
    function openPlace(place, countryName) {
        document.getElementById('dialog-kind').textContent = place.kind || '';
        document.getElementById('dialog-title').textContent = place.name;
        document.getElementById('dialog-region').textContent = [place.region, countryName]
            .filter(Boolean)
            .join(' · ');
        document.getElementById('dialog-about').textContent = place.about || '';
        document.getElementById('dialog-comment').textContent = place.comment || '';
        document.getElementById('dialog-comment-box').hidden = !place.comment;
        document.getElementById('dialog-link').href = mapsUrl(place, countryName);
        dialog.showModal();
    }

    function pinIcon() {
        return el(
            'svg:svg',
            { width: '30', height: '40', viewBox: '0 0 30 40', 'aria-hidden': 'true' },
            el('svg:path', {
                class: 'pl-pin-shape',
                d: 'M15 39C15 39 2 23.5 2 14.5a13 13 0 0 1 26 0C28 23.5 15 39 15 39Z',
            }),
            el('svg:circle', { cx: '15', cy: '14.5', r: '4.5', fill: '#fff' })
        );
    }

    function renderCountry(continent, geo) {
        setCrumbs(continent, geo.name);
        const mine = placesIn(geo.id).map((p) => ({ ...p, ...project(geo.proj, p.lon, p.lat) }));
        let state = { ...HOME_VIEW };
        let pins = [];
        let pinsKey = '';

        const svg = el(
            'svg:svg',
            { role: 'img', 'aria-label': `Mapa: ${geo.name}` },
            el('svg:path', { class: 'pl-neighbours', d: geo.context }),
            el('svg:path', { class: 'pl-land', d: geo.land }),
            el('svg:path', { class: 'pl-water', d: geo.lakes }),
            el('svg:path', { class: 'pl-borders', d: geo.inner })
        );
        const layer = el('div', { class: 'pl-pins' });
        const tooltip = el('div', { class: 'pl-tooltip', hidden: '' });
        const control = (label, text, action) =>
            el('button', { type: 'button', 'aria-label': label, onclick: action }, text);
        const controls = el(
            'div',
            { class: 'pl-controls' },
            control('Aproximar', '+', () => zoomAt(1.8, 0.5, 0.5)),
            control('Afastar', '−', () => zoomAt(1 / 1.8, 0.5, 0.5)),
            control('Ver o país inteiro', '⤢', () => setView(HOME_VIEW))
        );
        const map = el('div', { class: 'pl-map pl-zoomable' }, svg, layer, tooltip, controls);

        const frame = () => ({
            x: state.cx - 500 / state.z,
            y: state.cy - 350 / state.z,
            w: 1000 / state.z,
            h: 700 / state.z,
        });
        const fraction = (point) => {
            const f = frame();
            return { x: (point.x - f.x) / f.w, y: (point.y - f.y) / f.h };
        };

        function showTooltip(point, text, height) {
            const at = fraction(point);
            tooltip.textContent = text;
            tooltip.hidden = false;
            const half = tooltip.offsetWidth / 2;
            const left = clamp(at.x * map.clientWidth, half + 4, map.clientWidth - half - 4);
            const below = at.y * map.clientHeight < height + 40;
            tooltip.style.left = `${left}px`;
            tooltip.style.top = `${at.y * 100}%`;
            tooltip.style.transform = below
                ? 'translate(-50%, 12px)'
                : `translate(-50%, calc(-100% - ${height + 6}px))`;
        }
        const hideTooltip = () => {
            tooltip.hidden = true;
        };

        /* Pins muito próximos na tela viram um círculo com a quantidade. */
        function groupPlaces() {
            const width = map.clientWidth || 800;
            const near = state.z >= ZMAX - 0.01 ? 0 : (32 * (1000 / width)) / state.z;
            const groups = [];
            mine.forEach((place, index) => {
                const group = groups.find((g) => Math.hypot(g.x - place.x, g.y - place.y) < near);
                if (!group) {
                    groups.push({ x: place.x, y: place.y, items: [place], ids: [index] });
                    return;
                }
                group.items.push(place);
                group.ids.push(index);
                group.x = group.items.reduce((a, p) => a + p.x, 0) / group.items.length;
                group.y = group.items.reduce((a, p) => a + p.y, 0) / group.items.length;
            });
            return groups;
        }

        function createPin(group) {
            const single = group.items.length === 1;
            const names = group.items.map((p) => p.name).join(', ');
            const button = el(
                'button',
                {
                    type: 'button',
                    class: single ? 'pl-pin' : 'pl-pin is-group',
                    'aria-label': single ? names : `${group.items.length} lugares: ${names}`,
                    onclick: () => {
                        hideTooltip();
                        if (single) openPlace(group.items[0], geo.name);
                        else setView({ z: state.z * 3, cx: group.x, cy: group.y });
                    },
                    onpointerenter: () => showTooltip(group, names, single ? 40 : 18),
                    onfocus: () => showTooltip(group, names, single ? 40 : 18),
                    onpointerleave: hideTooltip,
                    onblur: hideTooltip,
                },
                single ? pinIcon() : el('span', null, String(group.items.length))
            );
            return { button, group };
        }

        function draw() {
            const f = frame();
            svg.setAttribute('viewBox', `${f.x} ${f.y} ${f.w} ${f.h}`);
            const groups = groupPlaces();
            const key = groups.map((g) => g.ids.join('-')).join('|');
            if (key !== pinsKey) {
                pinsKey = key;
                pins = groups.map(createPin);
                layer.replaceChildren(...pins.map((p) => p.button));
            }
            pins.forEach(({ button, group }) => {
                const at = fraction(group);
                button.hidden = at.x < 0 || at.x > 1 || at.y < 0 || at.y > 1;
                button.style.left = `${at.x * 100}%`;
                button.style.top = `${at.y * 100}%`;
            });
            // sem zoom, o toque vertical continua rolando a página
            map.style.touchAction = state.z > 1 ? 'none' : 'pan-y';
        }

        function setView(next) {
            state = clampView(next);
            hideTooltip();
            draw();
        }

        function zoomAt(factor, fx, fy) {
            const z = clamp(state.z * factor, 1, ZMAX);
            const wx = state.cx - 500 / state.z + (fx * 1000) / state.z;
            const wy = state.cy - 350 / state.z + (fy * 700) / state.z;
            setView({ z, cx: wx - (fx * 1000) / z + 500 / z, cy: wy - (fy * 700) / z + 350 / z });
        }

        map.addEventListener(
            'wheel',
            (e) => {
                const factor = Math.exp(-e.deltaY * 0.0018);
                // no limite do zoom, a roda volta a rolar a página
                if (clamp(state.z * factor, 1, ZMAX) === state.z) return;
                e.preventDefault();
                const box = map.getBoundingClientRect();
                zoomAt(
                    factor,
                    (e.clientX - box.left) / box.width,
                    (e.clientY - box.top) / box.height
                );
            },
            { passive: false }
        );

        const pointers = new Map();
        map.addEventListener('pointerdown', (e) => {
            if (e.target.closest('button')) return;
            map.setPointerCapture(e.pointerId);
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        });
        map.addEventListener('pointermove', (e) => {
            const previous = pointers.get(e.pointerId);
            if (!previous) return;
            const next = { x: e.clientX, y: e.clientY };
            const other = [...pointers].find(([id]) => id !== e.pointerId);
            pointers.set(e.pointerId, next);
            const box = map.getBoundingClientRect();
            if (other) {
                const o = other[1];
                const before = Math.hypot(previous.x - o.x, previous.y - o.y);
                const after = Math.hypot(next.x - o.x, next.y - o.y);
                if (before > 0) {
                    zoomAt(
                        after / before,
                        ((next.x + o.x) / 2 - box.left) / box.width,
                        ((next.y + o.y) / 2 - box.top) / box.height
                    );
                }
                return;
            }
            setView({
                z: state.z,
                cx: state.cx - ((next.x - previous.x) / box.width) * (1000 / state.z),
                cy: state.cy - ((next.y - previous.y) / box.height) * (700 / state.z),
            });
        });
        const release = (e) => pointers.delete(e.pointerId);
        map.addEventListener('pointerup', release);
        map.addEventListener('pointercancel', release);

        const list = mine.map((place) =>
            el(
                'button',
                {
                    type: 'button',
                    class: 'pl-card pl-place',
                    onclick: () => {
                        setView({ z: 10, cx: place.x, cy: place.y });
                        openPlace(place, geo.name);
                    },
                    onpointerenter: () => showTooltip(place, place.name, 40),
                    onpointerleave: hideTooltip,
                },
                el('strong', null, place.name),
                el(
                    'span',
                    { class: 'pl-muted' },
                    [place.kind, place.region].filter(Boolean).join(' · ')
                )
            )
        );

        view.replaceChildren(
            el('h2', null, geo.name),
            map,
            el(
                'p',
                { class: 'pl-muted' },
                'Use a roda do mouse, o gesto de pinça ou os botões para aproximar. Arraste para mover. Um círculo com número reúne lugares próximos.'
            ),
            el('h3', null, plural(mine.length, 'lugar favorito', 'lugares favoritos')),
            el('div', { class: 'pl-places' }, ...list)
        );

        const observer = new ResizeObserver(draw);
        observer.observe(map);
        cleanup = () => observer.disconnect();
        draw();
    }

    /* ── Rotas ──────────────────────────────────────────────────────────── */
    async function render() {
        const id = ++renderId;
        const [continentId, code] = location.hash.slice(1).split('/');
        const continent = continents.find((c) => c.id === continentId);
        cleanup();
        cleanup = () => {};
        if (dialog.open) dialog.close();

        if (!continent) return renderHome();
        const country = continent.countries.find((c) => c.id === code);
        if (!country || !placesIn(country.id).length) return renderContinent(continent);

        try {
            if (!countryMaps.has(code)) countryMaps.set(code, await getJson(`maps/${code}.json`));
        } catch (error) {
            console.error(error);
            if (id !== renderId) return;
            setCrumbs(continent, country.name);
            view.replaceChildren(
                el('p', { class: 'pl-intro' }, `O mapa de ${country.name} ainda não foi gerado.`)
            );
            return;
        }
        if (id === renderId) renderCountry(continent, countryMaps.get(code));
    }

    document.getElementById('dialog-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
        if (e.target === dialog) dialog.close();
    });

    Promise.all([getJson('maps/continents.json'), getJson('places.json')])
        .then(([maps, list]) => {
            continents = maps.continents;
            places = list;
            const known = new Set(continents.flatMap((c) => c.countries.map((k) => k.id)));
            places
                .filter((p) => !known.has(p.country))
                .forEach((p) => console.warn(`País desconhecido em places.json: ${p.country}`));
            document.getElementById('example-note').hidden = !places.some((p) => p.example);
            window.addEventListener('hashchange', render);
            render();
        })
        .catch((error) => {
            console.error(error);
            view.textContent = 'Não foi possível carregar os lugares.';
        });
})();
