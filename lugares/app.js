/* Página /lugares: continentes → mapa do continente → mapa do país com pins.
   Rotas: #  |  #eu  |  #eu/ENG  |  #af/ZAF/cidade-do-cabo (aba de uma viagem) */
(function () {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    const ATTRIBUTION =
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
    const VISITED = '#2a6fd6';
    const UNVISITED = '#cfc9bc';
    // uma cor por dia da road trip
    const DAY_COLORS = [
        '#d55e00',
        '#009e73',
        '#cc79a7',
        '#e69f00',
        '#7b3fb5',
        '#222222',
        '#56b4e9',
    ];

    const view = document.getElementById('view');
    const crumbs = document.getElementById('crumbs');
    const dialog = document.getElementById('place-dialog');

    let continents = [];
    let places = [];
    let routes = [];
    let routeLines = {};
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
    const visitedIn = (continent) => continent.countries.filter((c) => placesIn(c.id).length);
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const slugify = (text) =>
        text
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');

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
        // só aparecem os continentes que têm algum lugar cadastrado
        const cards = continents
            .filter((c) => visitedIn(c).length)
            .map((continent) => {
                const visited = visitedIn(continent);
                const total = visited.reduce((n, c) => n + placesIn(c.id).length, 0);
                const summary = `${plural(visited.length, 'país visitado', 'países visitados')} · ${plural(total, 'lugar', 'lugares')}`;
                return el(
                    'a',
                    { class: 'pl-card pl-continent', href: `#${continent.id}` },
                    el(
                        'svg:svg',
                        { viewBox: '0 0 1000 700', 'aria-hidden': 'true' },
                        el('svg:path', { d: continent.silhouette, fill: VISITED })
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

        const visited = visitedIn(continent);
        const legend = el(
            'div',
            { class: 'pl-legend' },
            el('span', null, el('i', { style: `background:${VISITED}` }), 'Visitado'),
            el('span', null, el('i', { style: `background:${UNVISITED}` }), 'Ainda não')
        );
        const list = el(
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
        );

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

    /* ── Road trips ─────────────────────────────────────────────────────── */
    // junta cada parada de routes.json ao lugar ou ao ponto de passagem correspondente
    function tripsOf(code, current, mine, wrapLon) {
        return routes
            .filter((route) => route.country === code && (!current || route.trip === current))
            .map((route) => {
                const find = (name) => {
                    const place = mine.find((p) => p.name === name);
                    if (place)
                        return {
                            name,
                            place,
                            lat: place.lat,
                            lon: place.lon,
                            latlng: place.latlng,
                        };
                    const point = (route.points || {})[name];
                    if (point) {
                        const [lat, lon] = point;
                        return { name, lat, lon, latlng: L.latLng(lat, wrapLon(lon)) };
                    }
                    console.warn(`Parada desconhecida em routes.json: ${name}`);
                    return null;
                };
                const days = route.days.map((names, i) => {
                    const stops = names.map(find).filter(Boolean);
                    const query = stops
                        .map((s) => `${s.lon.toFixed(6)},${s.lat.toFixed(6)}`)
                        .join(';');
                    // o traçado só vale se foi calculado para as paradas atuais
                    const saved = (routeLines[route.id] || [])[i];
                    const byRoad = saved && saved.query === query;
                    const line = byRoad
                        ? saved.line.map(([lat, lon]) => L.latLng(lat, wrapLon(lon)))
                        : stops.map((s) => s.latlng);
                    return { stops, line, byRoad, color: DAY_COLORS[i % DAY_COLORS.length] };
                });
                return { name: route.name, days };
            });
    }

    function drawTrip(map, trip) {
        const options = { pane: 'route', lineCap: 'round', lineJoin: 'round' };
        trip.days.forEach((day) => {
            const dashArray = day.byRoad ? null : '2 9';
            day.casing = L.polyline(day.line, {
                ...options,
                color: '#fff',
                weight: 7,
                interactive: false,
            }).addTo(map);
            day.path = L.polyline(day.line, { ...options, color: day.color, weight: 4, dashArray })
                .bindTooltip(el('span', null, `Dia ${trip.days.indexOf(day) + 1}`), {
                    className: 'pl-tip',
                    sticky: true,
                    direction: 'top',
                })
                .addTo(map);
        });
        // aeroporto e outros pontos de passagem não têm pin; aparecem como um ponto pequeno
        const points = new Map(
            trip.days.flatMap((d) => d.stops.filter((s) => !s.place).map((s) => [s.name, s]))
        );
        points.forEach((stop) => {
            L.circleMarker(stop.latlng, {
                pane: 'route',
                radius: 6,
                color: '#222',
                weight: 2,
                fillColor: '#fff',
                fillOpacity: 1,
            })
                .bindTooltip(el('span', null, stop.name), { className: 'pl-tip', direction: 'top' })
                .addTo(map);
        });
    }

    function tripSection(map, trip, countryName, padding) {
        const dayButtons = [];
        const rows = [];
        // selected: índice do dia, ou null para a viagem inteira
        function select(selected) {
            trip.days.forEach((day, i) => {
                const on = selected === null || selected === i;
                day.path.setStyle({ opacity: on ? 1 : 0.15 });
                day.casing.setStyle({ opacity: on ? 1 : 0 });
                if (selected === i) {
                    day.casing.bringToFront();
                    day.path.bringToFront();
                }
                rows[i].hidden = !on;
            });
            dayButtons.forEach((b) => {
                b.node.setAttribute('aria-pressed', String(b.value === selected));
            });
            const shown = selected === null ? trip.days : [trip.days[selected]];
            // folga maior à direita, onde ficam os botões de zoom
            map.fitBounds(L.latLngBounds(shown.flatMap((d) => d.line)), {
                paddingTopLeft: padding,
                paddingBottomRight: padding.add([32, 8]),
                animate: false,
            });
        }
        const dayButton = (value, label, color) => {
            const node = el(
                'button',
                {
                    type: 'button',
                    class: 'pf-chip pl-day',
                    'aria-pressed': 'false',
                    onclick: () => select(value),
                },
                color ? el('i', { style: `background:${color}` }) : null,
                label
            );
            dayButtons.push({ node, value });
            return node;
        };
        const stopNode = (stop) =>
            stop.place
                ? el(
                      'button',
                      {
                          type: 'button',
                          class: 'pl-stop',
                          onclick: () => {
                              map.setView(stop.latlng, 16, { animate: false });
                              openPlace(stop.place, countryName);
                          },
                      },
                      stop.name
                  )
                : el('span', null, stop.name);
        trip.days.forEach((day, i) => {
            rows.push(
                el(
                    'div',
                    { class: 'pl-leg', style: `border-color:${day.color}` },
                    el('h4', null, `Dia ${i + 1}`),
                    el('ol', null, ...day.stops.map((s) => el('li', null, stopNode(s))))
                )
            );
        });
        const byRoad = trip.days.filter((d) => d.byRoad).length;
        let note = 'Linhas tracejadas ligam as paradas em linha reta; não são o caminho real.';
        if (byRoad === trip.days.length)
            note =
                'Traçado calculado pelas estradas a partir das paradas (OSRM, dados do OpenStreetMap). Pode diferir do caminho percorrido.';
        else if (byRoad)
            note =
                'Linhas contínuas são calculadas pelas estradas (OSRM, dados do OpenStreetMap) e podem diferir do caminho percorrido. Linhas tracejadas ligam as paradas em linha reta.';
        return el(
            'section',
            { class: 'pl-trip', 'aria-label': trip.name },
            el('h3', null, trip.name),
            el(
                'div',
                { class: 'pl-chips' },
                dayButton(null, 'Viagem inteira'),
                ...trip.days.map((day, i) => dayButton(i, `Dia ${i + 1}`, day.color))
            ),
            ...rows,
            el('p', { class: 'pl-muted' }, note)
        );
    }

    /* Mapa com ruas (Leaflet + OpenStreetMap). De longe, o que está fora do país fica
       encoberto; ao aproximar, a máscara sai, porque o contorno é simplificado. */
    function renderCountry(continent, geo, slug) {
        setCrumbs(continent, geo.name);
        // mantém as longitudes contínuas em países que cruzam o meridiano 180
        const wrapLon = (lon) => ((lon - geo.lon0 + 540) % 360) - 180 + geo.lon0;
        const all = placesIn(geo.id).map((p) => ({
            ...p,
            latlng: L.latLng(p.lat, wrapLon(p.lon)),
        }));
        // só há abas quando o país tem mais de uma viagem
        const tripName = (p) => p.trip || 'Outros lugares';
        const groups = [...new Set(all.map(tripName))];
        const current =
            groups.length > 1 ? groups.find((g) => slugify(g) === slug) || groups[0] : null;
        const mine = current ? all.filter((p) => tripName(p) === current) : all;
        const tabs = current
            ? el(
                  'nav',
                  { class: 'pl-chips', 'aria-label': 'Viagens' },
                  ...groups.map((g) =>
                      el(
                          'a',
                          {
                              class: 'pf-chip pl-tab',
                              href: `#${continent.id}/${geo.id}/${slugify(g)}`,
                              'aria-current': g === current ? 'page' : null,
                          },
                          `${g} · ${all.filter((p) => tripName(p) === g).length}`
                      )
                  )
              )
            : null;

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

        const trips = tripsOf(geo.id, current, mine, wrapLon);
        const tripSlot = el('div', { class: 'pl-trips' });

        view.replaceChildren(
            ...[el('h2', null, geo.name), tabs, frame].filter(Boolean),
            el(
                'p',
                { class: 'pl-muted' },
                'Use a roda do mouse, o gesto de pinça ou os botões para aproximar. Arraste para mover. Um círculo com número reúne lugares próximos.'
            ),
            tripSlot,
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
        all.forEach((p) => bounds.extend(p.latlng));
        // acima da máscara do país e abaixo dos pins
        map.createPane('route').style.zIndex = 450;
        const padding = L.point(24, 24);
        // numa aba, a visão inicial enquadra a viagem; dá para afastar até o país inteiro
        const focus = current
            ? L.latLngBounds([
                  ...mine.map((p) => p.latlng),
                  ...trips.flatMap((t) => t.days.flatMap((d) => d.line)),
              ])
            : null;
        const showAll = () =>
            focus
                ? map.fitBounds(focus, {
                      paddingTopLeft: [32, 56],
                      paddingBottomRight: [72, 32],
                      maxZoom: 14,
                      animate: false,
                  })
                : map.fitBounds(bounds, { padding, animate: false });
        const resetLabel = current ? 'Ver todos os lugares da viagem' : 'Ver o país inteiro';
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

        // centro do desenho na tela: o pin fica acima do ponto, o círculo fica sobre ele
        function iconCenter(items, zoom) {
            const area = L.latLngBounds(items.map((p) => p.latlng));
            const point = map.project(area.getCenter(), zoom);
            return items.length > 1 ? point : point.subtract([0, 25]);
        }

        // junta marcadores que ficariam um por cima do outro e atrapalhariam o clique
        function mergeOverlapping(groups, zoom) {
            for (let i = 0; i < groups.length; i += 1) {
                const center = iconCenter(groups[i].items, zoom);
                const j = groups.findIndex(
                    (g, k) => k !== i && iconCenter(g.items, zoom).distanceTo(center) < 32
                );
                if (j < 0) continue;
                groups[i].items.push(...groups[j].items);
                groups.splice(j, 1);
                i = -1;
            }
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
            if (zoom < map.getMaxZoom()) mergeOverlapping(groups, zoom);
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
                    title: resetLabel,
                    'aria-label': resetLabel,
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
        trips.forEach((trip) => {
            drawTrip(map, trip);
            tripSlot.append(tripSection(map, trip, geo.name, padding.multiplyBy(1.5)));
        });
        if (trips.length) {
            map.attributionControl.addAttribution(
                '<a href="https://www.openstreetmap.org/fixthemap">Corrigir o mapa</a>'
            );
        }
        cleanup = () => map.remove();
    }

    /* ── Rotas ──────────────────────────────────────────────────────────── */
    async function render() {
        const id = ++renderId;
        const [continentId, code, slug] = location.hash.slice(1).split('/');
        const continent = continents.find((c) => c.id === continentId);
        cleanup();
        cleanup = () => {};
        if (dialog.open) dialog.close();

        if (!continent || !visitedIn(continent).length) return renderHome();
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
        if (id === renderId) renderCountry(continent, countryMaps.get(code), slug);
    }

    document.getElementById('dialog-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
        if (e.target === dialog) dialog.close();
    });

    Promise.all([
        getJson('maps/continents.json'),
        getJson('places.json'),
        getJson('routes.json'),
        getJson('route-lines.json'),
    ])
        .then(([maps, list, trips, lines]) => {
            continents = maps.continents;
            places = list;
            routes = trips;
            routeLines = lines;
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
