#!/usr/bin/env python3
"""Calcula o traçado das road trips pelas estradas e grava route-lines.json.

Lê routes.json e places.json e faz um pedido por dia ao servidor de demonstração do OSRM,
com mais de um segundo entre eles, como pede https://routing.openstreetmap.de/about.html.
Só usa a biblioteca padrão: python3 lugares/build_routes.py
"""
import json
import os
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
SERVER = os.environ.get('OSRM_SERVER', 'https://router.project-osrm.org')
AGENT = 'build_routes.py (+https://github.com/felipesasso/felipesasso.github.io)'


def read(name):
    return json.loads((HERE / name).read_text(encoding='utf-8'))


def day_query(route, places, stops):
    """Coordenadas do dia no formato do OSRM (lon,lat), o mesmo que app.js compara."""
    coords = {p['name']: (p['lat'], p['lon']) for p in places if p['country'] == route['country']}
    coords.update(route.get('points', {}))
    missing = [name for name in stops if name not in coords]
    if missing:
        raise SystemExit(f"{route['id']}: parada sem coordenada: {', '.join(missing)}")
    return ';'.join(f'{coords[name][1]:.6f},{coords[name][0]:.6f}' for name in stops)


def fetch_route(query):
    url = f'{SERVER}/route/v1/driving/{query}?overview=full&geometries=geojson'
    request = urllib.request.Request(url, headers={'User-Agent': AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        data = json.load(response)
    if data.get('code') != 'Ok':
        raise SystemExit(f"o servidor de rotas respondeu {data.get('code')}: {url}")
    return data['routes'][0]


def main():
    places = read('places.json')
    result = {}
    for route in read('routes.json'):
        result[route['id']] = []
        for number, stops in enumerate(route['days'], 1):
            query = day_query(route, places, stops)
            found = fetch_route(query)
            line = [[round(lat, 5), round(lon, 5)] for lon, lat in found['geometry']['coordinates']]
            result[route['id']].append({'query': query, 'line': line})
            print(f"{route['name']}, dia {number}: {found['distance'] / 1000:.0f} km")
            time.sleep(1.5)
    text = json.dumps(result, separators=(',', ':'))
    (HERE / 'route-lines.json').write_text(text + '\n', encoding='utf-8')
    print(f'route-lines.json: {len(text) // 1024} KB')


if __name__ == '__main__':
    main()
