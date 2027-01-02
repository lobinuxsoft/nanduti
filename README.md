# La página de Ñandutí

La web de [Ñandutí](https://lobinuxsoft.github.io/nanduti/), los fondos de pantalla animados con shaders para KDE Plasma 6
y Windows. El código de la app está en otro repositorio, que es privado.

**¿Encontraste un error o tenés una idea?** Contalo en [Issues](../../issues/new/choose). Desde la app es más fácil:
*Reportar un problema* ya completa los datos de tu equipo.

*This is the website of Ñandutí. The app's code is in another repository, which is private. To report a problem or
propose an idea, open an [issue](../../issues/new/choose): the forms are in English too.*

© 2026 Matias Galarza. Todos los derechos reservados: ver [licencia.txt](docs/licencia.txt). *All rights reserved: see
[license.txt](docs/license.txt).* Las tipografías Unbounded y Figtree tienen la suya, la SIL OFL 1.1
([fonts/OFL.txt](docs/fonts/OFL.txt)). La app tiene su propia licencia, que viene con ella.

## Cómo se publica

GitHub Pages publica la carpeta `docs/` de `main` tal cual: un cambio se ve a los pocos minutos de llegar ahí. No hay paso de
compilación. Los archivos de esta tabla están en `docs/`, salvo los formularios.

| Archivo | Qué es |
|---|---|
| `index.html` | La portada |
| `tutorial.html` | El tutorial del editor por nodos |
| `nodos.html` | La referencia: cada nodo con sus entradas, ajustes, salidas y un ejemplo en vivo |
| `player.js`, `live.js` | Dibujan los shaders dentro de la página |
| `guide.js` | Los videos, los botones de copiar, el índice y el buscador |
| `recetas/*.json` | Los grafos del tutorial, tal como los guardó la app |
| `node-examples.mjs` | Un grafo chico por nodo, para su ejemplo. También con grupos y estructuras |
| `programs/*.json`, `img/ejemplos/` | Los escribe `build-nodes.mjs`: no se editan a mano |
| `shaders/` | Los fondos de la portada, que también se bajan. Los escribe `build-shaders.mjs` |
| `clips/` | Los videos: `.webm`, `.mp4` y su cuadro fijo `.webp` |
| `.github/ISSUE_TEMPLATE/` | Los formularios que abre la app. El nombre de cada archivo y los campos `error`, `shader` y `sistema` no se cambian de un solo lado |

La dirección de la web está escrita entera en `og:image` y `tdm-policy` de los tres `.html`, en
`.github/ISSUE_TEMPLATE/config.yml` y acá arriba. Si cambia el nombre del repositorio, se cambia ahí.

## Cuando la app suma algo

Los programas de acá leen el código de la app. Tiene que estar en tu PC, en una carpeta al lado de esta, con las
dependencias instaladas (`npm ci` en su carpeta `app/`).

1. **Un nodo nuevo, o uno que cambió:** sumale un ejemplo en `node-examples.mjs` y corré

   ```bash
   node docs/build-nodes.mjs ../nanduti-app
   ```

   Lee el catálogo del editor y escribe la referencia, la lista «uno por uno» y el código de cada receta, la cantidad de
   nodos y los ejemplos de la portada. Si a un nodo le falta el ejemplo, o si una receta ya no arma, se detiene y dice
   cuál. Con `--check` no escribe nada: solo avisa si algo quedó viejo. Pide Node 22.18 o más nuevo.
2. **Un ejemplo o un juego nuevo:** el mismo comando lo suma a la portada.
3. **Una capacidad que no es un nodo** (un atajo, un botón, otra forma de guardar): contala en `tutorial.html`. Si era
   una de «Lo que todavía no hace», sacala de ahí.
4. **Una pantalla que cambió:** volvé a grabar los videos y las capturas donde aparece.
5. **Un requisito, un paquete o un nombre de archivo que cambió:** está en *Instalar*, en `index.html`.

El script usa `app/src/graph/` (`nodes.ts`, `model.ts`, `parse.ts` y `generate.ts`) y `app/src/examples/`. Si esos archivos
se mudan, hay que cambiarle las rutas.

## Una receta nueva

Armala en la app, guardala, y copiá su `graph.json` de la carpeta de shaders guardados a `recetas/<nombre>.json`. Si
usa una imagen, cambiá su dirección por el nombre de una que esté en `img/`. En `tutorial.html` van las marcas
`<!-- receta nombre --><!-- /receta nombre -->` donde quieras la lista, y `data-live="recetas:nombre"` donde quieras
verla.

Los shaders de otros autores no van ni al repo ni a la página.
