# Lugares

Página `/lugares/`: continentes, mapa do continente e mapa de cada país visitado. Só aparecem os
continentes que têm algum lugar em `places.json`.

## Adicionar um lugar

Inclua um item em `places.json`:

| campo | descrição |
| --- | --- |
| `country` | código do país no Natural Earth (`ITA`, `BRA`, `ENG`, `SCT`; França continental é `FXX`) |
| `name`, `region` | nome e cidade (a lista é agrupada por `region`) |
| `category`, `kind` | seção da lista (ex.: `Turismo`) e o que é o lugar (`kind` é opcional) |
| `lat`, `lon` | coordenadas em graus decimais |
| `about`, `comment` | descrição e seu comentário (opcionais) |
| `mapsUrl` | link do Google Maps (opcional; sem ele, o link é uma busca por `query` ou pelo nome) |
| `example` | `true` só nos itens de exemplo; enquanto houver algum, a página mostra um aviso |

## País novo

Depois de adicionar o primeiro lugar de um país, gere o mapa dele e faça commit de `maps/`:

```sh
pip install shapely
python3 lugares/build_maps.py
```

## Testar localmente

Na raiz do repositório, rode `python3 -m http.server` e abra <http://localhost:8000/lugares/>.

## Mapa de ruas

O mapa de cada país usa [Leaflet](https://leafletjs.com/) 1.9.4 (copiado em `vendor/leaflet/`) com os
tiles do OpenStreetMap, carregados de `tile.openstreetmap.org`. O serviço é gratuito, sem garantia
de disponibilidade, e tem uma [política de uso](https://operations.osmfoundation.org/policies/tiles/):
mantenha a atribuição visível no mapa.

Os contornos vêm do [Natural Earth](https://www.naturalearthdata.com/) (domínio público).
