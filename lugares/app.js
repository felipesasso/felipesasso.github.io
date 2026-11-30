/* Página /lugares: continentes → mapa do continente → mapa do país com pins.
   Rotas: #  |  #eu  |  #eu/ENG                                              */
(function () {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    const ATTRIBUTION =
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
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
        document.getElementById('dialog-kind').textContent = place.kind || place.category || '';
        document.getElementById('dialog-title').textContent = place.name;
        document.getElementById('dialog-region').textContent = [place.region, countryName]
            .filter(Boolean)
            .join(' · ');
        document.getElementById('dialog-about').textContent = place.about || '';
        document.getElementById('dialog-about').hidden = !place.about;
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

    /* Mapa com ruas (Leaflet + OpenStreetMap). De longe, o que está fora do país fica
       encoberto; ao aproximar, a máscara sai, porque o contorno é simplificado. */
    function renderCountry(continent, geo) {
        setCrumbs(continent, geo.name);
        // mantém as longitudes contínuas em países que cruzam o meridiano 180
        const wrapLon = (lon) => ((lon - geo.lon0 + 540) % 360) - 180 + geo.lon0;
        const mine = placesIn(geo.id).map((p) => ({
            ...p,
            latlng: L.latLng(p.lat, wrapLon(p.lon)),
        }));

        const canvas = el('div', {
            class: 'pl-leaflet',
            role: 'region',
            'aria-label': `Mapa: ${geo.name}`,
        });
        const frame = el('div', { class: 'pl-map pl-country-map' }, canvas);
        let markers = [];
        const markerOf = (place) => markers.find((m) => m.items.includes(place))?.marker;

        const placeButton = (place) =>
            el(
                'button',
                {
                    type: 'button',
                    class: 'pl-card pl-place',
                    onclick: () => {
                        map.setView(place.latlng, 16, { animate: false });
                        openPlace(place, geo.name);
                    },
                    onpointerenter: () => markerOf(place)?.openTooltip(),
                    onpointerleave: () => markerOf(place)?.closeTooltip(),
                },
                el('strong', null, place.name),
                place.kind ? el('span', { class: 'pl-muted' }, place.kind) : null
            );

        // lista agrupada por cidade e, dentro dela, por categoria, na ordem de places.json
        const unique = (items, key) => [...new Set(items.map((p) => p[key] || ''))];
        const list = unique(mine, 'region').flatMap((region) => {
            const local = mine.filter((p) => (p.region || '') === region);
            const sections = unique(local, 'category').flatMap((category) => [
                category ? el('h4', null, category) : null,
                el(
                    'div',
                    { class: 'pl-places' },
                    ...local.filter((p) => (p.category || '') === category).map(placeButton)
                ),
            ]);
            return [region ? el('h3', null, `${region} · ${local.length}`) : null, ...sections];
        });

        view.replaceChildren(
            el('h2', null, geo.name),
            frame,
            el(
                'p',
                { class: 'pl-muted' },
                'Use a roda do mouse, o gesto de pinça ou os botões para aproximar. Arraste para mover. Um círculo com número reúne lugares próximos.'
            ),
            el('p', null, plural(mine.length, 'lugar favorito', 'lugares favoritos')),
            ...list.filter(Boolean)
        );

        // o Leaflet precisa do elemento já inserido na página para medir o tamanho
        const map = L.map(canvas, {
            zoomControl: false,
            zoomSnap: 0.25,
            maxZoom: 19,
            maxBoundsViscosity: 0.8,
        });
        L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map);

        const bounds = L.latLngBounds(geo.bounds);
        mine.forEach((p) => bounds.extend(p.latlng));
        const padding = L.point(24, 24);
        const showAll = () => map.fitBounds(bounds, { padding, animate: false });
        let homeZoom = 0;
        function setHome() {
            // medindo quase zero (elemento oculto), o cálculo levaria o mapa ao zoom máximo
            const size = map.getSize();
            if (size.x <= 2 * padding.x || size.y <= 2 * padding.y) return;
            map.setMinZoom(0);
            homeZoom = map.getBoundsZoom(bounds, false, padding.multiplyBy(2));
            map.setMinZoom(homeZoom);
        }

        const outside = [-360, 360].map((d) => geo.lon0 + d);
        const world = [
            [-85, outside[0]],
            [85, outside[0]],
            [85, outside[1]],
            [-85, outside[1]],
        ];
        const outline = L.layerGroup([
            L.polygon([world, ...geo.outline], {
                stroke: false,
                fillColor: '#e6e2d9',
                fillOpacity: 0.85,
                interactive: false,
            }),
            L.polygon(geo.outline, {
                fill: false,
                color: '#2a6fd6',
                weight: 1.5,
                interactive: false,
            }),
        ]);
        const syncOutline = () => {
            if (map.getZoom() < homeZoom + 3) outline.addTo(map);
            else outline.remove();
        };

        /* Pins muito próximos na tela viram um círculo com a quantidade. */
        const layer = L.layerGroup().addTo(map);
        let pinsKey = '';

        function createPin(items) {
            const single = items.length === 1;
            const names = items.map((p) => p.name).join(', ');
            const area = L.latLngBounds(items.map((p) => p.latlng));
            const icon = L.divIcon({
                className: single ? 'pl-pin' : 'pl-pin is-group',
                html: single ? pinIcon() : el('span', null, String(items.length)),
                iconSize: [44, 44],
                iconAnchor: single ? [22, 44] : [22, 22],
            });
            const marker = L.marker(area.getCenter(), { icon, riseOnHover: true }).addTo(layer);
            // grupos grandes mostram só a quantidade, para o balão não ficar largo demais
            const regions = new Set(items.map((p) => p.region));
            const place = regions.size === 1 && items[0].region ? ` em ${items[0].region}` : '';
            const label = items.length > 3 ? `${items.length} lugares${place}` : names;
            marker.bindTooltip(el('span', null, label), {
                className: 'pl-tip',
                direction: 'top',
                offset: [0, single ? -40 : -18],
            });
            const activate = () => {
                if (single) openPlace(items[0], geo.name);
                else map.fitBounds(area, { padding: [60, 60], maxZoom: 19 });
            };
            marker.on('click', activate);
            marker.on('keypress', (e) => {
                if (e.originalEvent.key === 'Enter') activate();
            });
            marker
                .getElement()
                .setAttribute('aria-label', single ? names : `${items.length} lugares: ${names}`);
            return { marker, items };
        }

        function drawPins() {
            const zoom = map.getZoom();
            const groups = [];
            mine.forEach((place) => {
                const point = map.project(place.latlng, zoom);
                const group =
                    zoom < map.getMaxZoom() && groups.find((g) => g.point.distanceTo(point) < 32);
                if (group) group.items.push(place);
                else groups.push({ point, items: [place] });
            });
            const key = groups.map((g) => g.items.map((p) => mine.indexOf(p)).join('-')).join('|');
            if (key === pinsKey) return;
            pinsKey = key;
            layer.clearLayers();
            markers = groups.map((g) => createPin(g.items));
        }

        L.control
            .zoom({ position: 'topright', zoomInTitle: 'Aproximar', zoomOutTitle: 'Afastar' })
            .addTo(map);
        const reset = L.control({ position: 'topright' });
        reset.onAdd = () => {
            const button = el(
                'button',
                {
                    type: 'button',
                    class: 'pl-reset',
                    title: 'Ver o país inteiro',
                    'aria-label': 'Ver o país inteiro',
                    onclick: showAll,
                },
                '⤢'
            );
            const bar = el('div', { class: 'leaflet-bar' }, button);
            L.DomEvent.disableClickPropagation(bar);
            return bar;
        };
        reset.addTo(map);

        // no zoom mínimo, a roda para baixo volta a rolar a página
        frame.addEventListener(
            'wheel',
            (e) => {
                if (e.deltaY > 0 && map.getZoom() <= map.getMinZoom()) e.stopPropagation();
            },
            { capture: true, passive: true }
        );

        showAll();
        setHome();
        showAll();
        const limit = bounds.pad(0.5);
        map.setMaxBounds([
            [Math.max(limit.getSouth(), -85), limit.getWest()],
            [Math.min(limit.getNorth(), 85), limit.getEast()],
        ]);
        map.on('zoomend', () => {
            syncOutline();
            drawPins();
        });
        map.on('resize', () => {
            setHome();
            syncOutline();
        });
        syncOutline();
        drawPins();
        cleanup = () => map.remove();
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
