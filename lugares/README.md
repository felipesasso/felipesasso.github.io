# Lugares

Página `/lugares/`: continentes, mapa do continente e mapa de cada país visitado.

## Adicionar um lugar

Inclua um item em `places.json`:

| campo | descrição |
| --- | --- |
| `country` | código do país no Natural Earth (`CAN`, `BRA`, `ENG`, `SCT`; França continental é `FXX`) |
| `name`, `kind`, `region` | nome, o que é o lugar e onde fica |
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

Os contornos vêm do [Natural Earth](https://www.naturalearthdata.com/) (domínio público).
