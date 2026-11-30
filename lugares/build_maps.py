"""Gera os mapas da página /lugares a partir do Natural Earth (domínio público).

Rode sempre que adicionar em places.json um país que ainda não tem mapa:

    pip install shapely
    python3 lugares/build_maps.py

Saída: lugares/maps/continents.json e lugares/maps/<CODIGO>.json (um por país com lugares).
"""
import json
import math
import tempfile
import urllib.request
from pathlib import Path

from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import unary_union
from shapely.validation import make_valid

HERE = Path(__file__).resolve().parent
OUT = HERE / 'maps'
CACHE = Path(tempfile.gettempdir()) / 'natural-earth-5.1.2'
SOURCE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/'
WIDTH, HEIGHT = 1000, 700
CLIP = box(-20, -20, WIDTH + 20, HEIGHT + 20)

# Estes são divididos em "map units": ENG, SCT, WLS, NIR e FXX (França continental) etc.
SPLIT_INTO_UNITS = ('GBR', 'FRA')

# id, nome, nome no Natural Earth, centro (lon, lat), janela (lon min, lon max, lat min, lat max)
CONTINENTS = [
    ('na', 'América do Norte', 'North America', (-92, 50), (-168, -30, 8, 80)),
    ('sa', 'América do Sul', 'South America', (-60, -22), (-82, -34, -56, 13)),
    ('eu', 'Europa', 'Europe', (10, 53), (-24, 40, 35, 71)),
    ('af', 'África', 'Africa', (18, 2), (-18, 52, -35, 38)),
    ('as', 'Ásia', 'Asia', (88, 35), (35, 145, -8, 70)),
    ('oc', 'Oceania', 'Oceania', (145, -22), (112, 179, -47, 0)),
]
UN_REGION = {'Africa': 'Africa', 'Asia': 'Asia', 'Europe': 'Europe', 'Oceania': 'Oceania'}


def load(name):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f'{name}.geojson'
    if not path.exists():
        print('baixando', name)
        partial = path.with_suffix('.part')
        urllib.request.urlretrieve(SOURCE + path.name, partial)
        partial.rename(path)
    return json.loads(path.read_text(encoding='utf-8'))['features']


def units(scale):
    """Lista (código, nome, continente, geometria) de países e map units."""
    selected = [
        (f['properties']['ADM0_A3'], f)
        for f in load(f'ne_{scale}_admin_0_countries')
        if f['properties']['ADM0_A3'] not in SPLIT_INTO_UNITS + ('ATA',)
    ]
    selected += [
        (f['properties']['GU_A3'], f)
        for f in load(f'ne_{scale}_admin_0_map_units')
        if f['properties']['ADM0_A3'] in SPLIT_INTO_UNITS
    ]
    result = []
    for code, feature in selected:
        p = feature['properties']
        continent = p['CONTINENT']
        if continent.startswith('Seven seas'):
            continent = UN_REGION.get(p.get('REGION_UN'), continent)
        name = p.get('NAME_PT') or p['NAME']
        result.append((code, name, continent, make_valid(shape(feature['geometry']))))
    return result


def laea(lon, lat, lon0, lat0):
    """Projeção azimutal equivalente de Lambert (a mesma fórmula está em app.js)."""
    lam, phi, lam0, phi0 = map(math.radians, (lon, lat, lon0, lat0))
    d = 1 + math.sin(phi0) * math.sin(phi) + math.cos(phi0) * math.cos(phi) * math.cos(lam - lam0)
    k = math.sqrt(2 / max(d, 1e-6))
    return (
        k * math.cos(phi) * math.sin(lam - lam0),
        k * (math.cos(phi0) * math.sin(phi) - math.sin(phi0) * math.cos(phi) * math.cos(lam - lam0)),
    )


def polygons(g):
    if g.is_empty:
        return []
    if g.geom_type == 'Polygon':
        return [g]
    return [p for part in getattr(g, 'geoms', []) for p in polygons(part)]


def linestrings(g):
    if g.is_empty:
        return []
    if g.geom_type == 'LineString':
        return [g]
    return [s for part in getattr(g, 'geoms', []) for s in linestrings(part)]


class Projection:
    """Centraliza em (lon0, lat0) e ajusta os pontos dados ao quadro de 1000 x 700."""

    def __init__(self, lon0, lat0, lonlats, pad):
        points = [laea(lon, lat, lon0, lat0) for lon, lat in lonlats]
        xs, ys = [p[0] for p in points], [p[1] for p in points]
        s = min((WIDTH - 2 * pad) / (max(xs) - min(xs)), (HEIGHT - 2 * pad) / (max(ys) - min(ys)))
        self.params = dict(
            lon0=lon0,
            lat0=lat0,
            s=s,
            tx=WIDTH / 2 - s * (max(xs) + min(xs)) / 2,
            ty=HEIGHT / 2 + s * (max(ys) + min(ys)) / 2,
        )

    def point(self, lon, lat):
        p = self.params
        x, y = laea(lon, lat, p['lon0'], p['lat0'])
        return (p['tx'] + p['s'] * x, p['ty'] - p['s'] * y)

    def ring(self, ring):
        return [self.point(c[0], c[1]) for c in ring.coords]

    def geometry(self, g):
        result = []
        for polygon in polygons(g):
            outer = self.ring(polygon.exterior)
            if len(outer) < 4:
                continue
            holes = [self.ring(i) for i in polygon.interiors if len(i.coords) >= 4]
            result += polygons(make_valid(Polygon(outer, holes)))
        return result


def number(v, decimals):
    text = f'{v:.{decimals}f}'
    # só remove zeros depois do ponto decimal (100 não pode virar 1)
    return text.rstrip('0').rstrip('.') if '.' in text else text


def ring_path(coords, decimals, close=True):
    points = list(coords)[:-1] if close else list(coords)
    body = 'L'.join(f'{number(x, decimals)} {number(y, decimals)}' for x, y in points)
    return 'M' + body + ('Z' if close else '')


def svg_path(projection, g, tolerance, min_area, decimals):
    d = ''
    for polygon in projection.geometry(g):
        if not polygon.intersects(CLIP):
            continue
        for part in polygons(polygon.intersection(CLIP)):
            for simple in polygons(part.simplify(tolerance, preserve_topology=True)):
                if simple.area < min_area:
                    continue
                d += ring_path(simple.exterior.coords, decimals)
                for hole in simple.interiors:
                    if Polygon(hole).area >= min_area:
                        d += ring_path(hole.coords, decimals)
    return d


def build_continents(world):
    result = []
    for cid, name, key, (lon0, lat0), (west, east, south, north) in CONTINENTS:
        window = []
        for i in range(41):
            lon = west + (east - west) * i / 40
            lat = south + (north - south) * i / 40
            window += [(lon, south), (lon, north), (west, lat), (east, lat)]
        projection = Projection(lon0, lat0, window, 6)
        countries, context, members = [], '', []
        for code, country, continent, g in world:
            if continent != key:
                context += svg_path(projection, g, 0.7, 0.8, 1)
                continue
            # países minúsculos continuam na lista, mesmo que o contorno seja quase invisível
            d = svg_path(projection, g, 0.7, 0.8, 1) or svg_path(projection, g, 0, 0, 1)
            countries.append(dict(id=code, name=country, d=d))
            members += projection.geometry(g)
        merged = unary_union([m.buffer(0.8) for m in members]).buffer(-0.8)
        silhouette = ''.join(
            ring_path(p.exterior.coords, 0)
            + ''.join(ring_path(h.coords, 0) for h in p.interiors if Polygon(h).area >= 150)
            for p in polygons(merged.intersection(CLIP).simplify(2.0))
            if p.area >= 12
        )
        result.append(
            dict(id=cid, name=name, countries=countries, context=context, silhouette=silhouette)
        )
        print(f'{name}: {len(countries)} países')
    return result


def angle(a, b):
    """Distância angular em graus entre dois pontos (lon, lat)."""
    lon1, lat1, lon2, lat2 = map(math.radians, (*a, *b))
    c = math.sin(lat1) * math.sin(lat2) + math.cos(lat1) * math.cos(lat2) * math.cos(lon1 - lon2)
    return math.degrees(math.acos(max(-1.0, min(1.0, c))))


def center(polygon):
    """Centro esférico dos vértices (funciona para países que cruzam o meridiano 180)."""
    x = y = z = 0.0
    for lon, lat, *_ in polygon.exterior.coords:
        lam, phi = math.radians(lon), math.radians(lat)
        x += math.cos(phi) * math.cos(lam)
        y += math.cos(phi) * math.sin(lam)
        z += math.sin(phi)
    return (math.degrees(math.atan2(y, x)), math.degrees(math.atan2(z, math.hypot(x, y))))


def build_country(code, places, world, lakes, province_lines):
    matches = [u for u in world if u[0] == code]
    if not matches:
        raise SystemExit(f'Código de país desconhecido em places.json: {code}')
    _, name, continent_name, g = matches[0]
    parts = polygons(g)
    largest = max(parts, key=lambda p: p.area)
    lon0, lat0 = center(largest)

    # Enquadra o território principal e qualquer ilha que tenha um lugar seu.
    framed = [
        p for p in parts if p.area >= 0.15 * largest.area or angle(center(p), (lon0, lat0)) < 15
    ]
    for place in places:
        nearest = min(parts, key=lambda p: p.distance(shape_point(place)))
        if nearest not in framed:
            framed.append(nearest)
    vertices = [(c[0], c[1]) for p in framed for c in p.exterior.coords]
    projection = Projection(lon0, lat0, vertices, 28)

    km_per_unit = 6371 / projection.params['s']
    large = km_per_unit > 3
    tolerance = 0.2
    min_area = 0.25 if large else 0.05

    def near(geometry):
        return any(
            angle((c[0], c[1]), (lon0, lat0)) < 60
            for p in polygons(geometry)
            for c in p.exterior.coords
        )

    context = ''.join(
        svg_path(projection, other, 0.4, 0.8, 1)
        for other_code, _, _, other in world
        if other_code != code and near(other)
    )
    lake_rank = 4 if large else 9
    water = ''.join(
        svg_path(projection, lake, tolerance, 1.0, 1)
        for rank, lake in lakes
        if rank <= lake_rank and near(lake)
    )
    inner = ''
    for line_code, line in province_lines:
        if line_code != code:
            continue
        for segment in linestrings(line):
            points = [projection.point(c[0], c[1]) for c in segment.coords]
            inner += ring_path(LineString(points).simplify(tolerance).coords, 1, close=False)

    continent_id = next((c[0] for c in CONTINENTS if c[2] == continent_name), None)
    return dict(
        id=code,
        name=name,
        continent=continent_id,
        proj=projection.params,
        land=svg_path(projection, g, tolerance, min_area, 2),
        context=context,
        lakes=water,
        inner=inner,
    )


def shape_point(place):
    return shape({'type': 'Point', 'coordinates': [place['lon'], place['lat']]})


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{path.name}: {path.stat().st_size // 1024} KB')


def main():
    places = json.loads((HERE / 'places.json').read_text(encoding='utf-8'))
    OUT.mkdir(exist_ok=True)
    write(OUT / 'continents.json', dict(continents=build_continents(units('50m'))))

    world = units('10m')
    lakes = [
        (f['properties'].get('scalerank') or 0, make_valid(shape(f['geometry'])))
        for f in load('ne_10m_lakes')
    ]
    province_lines = [
        (f['properties'].get('ADM0_A3'), shape(f['geometry']))
        for f in load('ne_10m_admin_1_states_provinces_lines')
        if f['geometry']
    ]
    for code in sorted({p['country'] for p in places}):
        mine = [p for p in places if p['country'] == code]
        write(OUT / f'{code}.json', build_country(code, mine, world, lakes, province_lines))


if __name__ == '__main__':
    main()
