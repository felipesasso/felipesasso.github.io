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
| `trip` | viagem (opcional); se o país tiver mais de uma, cada uma vira uma aba |
| `lat`, `lon` | coordenadas em graus decimais |
| `about`, `comment` | descrição e seu comentário (opcionais) |
| `mapsUrl` | link do Google Maps (opcional; sem ele, o link é uma busca por `query` ou pelo nome) |
| `example` | `true` só nos itens de exemplo; enquanto houver algum, a página mostra um aviso |

## Road trip

`routes.json` descreve cada viagem: `id`, `country`, `trip` (a mesma de `places.json`), `name`, `days` (uma lista de paradas por dia,
na ordem percorrida) e `points`. Cada parada é o `name` de um lugar do mesmo país em `places.json`
ou uma chave de `points` (`[lat, lon]`), usada para pontos de passagem sem pin.

O traçado pelas estradas fica em `route-lines.json`. Depois de criar ou mudar uma viagem, gere de
novo e faça commit do arquivo:

```sh
python3 lugares/build_routes.py
```

O script usa o [servidor de demonstração do OSRM](https://routing.openstreetmap.de/about.html), que
aceita só uso leve (no máximo um pedido por segundo). O caminho calculado pode não ser o percorrido:
para corrigir, acrescente um ponto de passagem em `points` e na lista do dia. Enquanto um dia não
tiver traçado atualizado, a página liga as paradas com uma linha reta tracejada.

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
