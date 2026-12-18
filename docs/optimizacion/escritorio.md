# 1810 en navegador de escritorio

**Decisión.** Mantener ambos cambios solo en la compilación experimental `desktop-profile`. El JavaScript principal generado para producción sigue siendo idéntico byte por byte al de la primera medición de escritorio. Se redujo geometría, pero los resultados de fluidez no justifican activar los cambios.

Chromium 156, Apple M4 con Metal, ventana de 1920 × 1080, escala del dispositivo 1, calidad alta. El juego sigue generando el mundo a 640 × 360 y ampliándolo como pixel art. La referencia para los cambios de esta ronda incluye las optimizaciones anteriores del proyecto compartido.

## Cambios gráficos

- [Árboles](../../src/three/forest.ts). Three r186 comprueba la visibilidad del lote justo antes de dibujar cada mapa de sombras. Recorrer las cajas desde el final permite obtener el último árbol que podría proyectar sombra en esa cara. Se acorta temporalmente el número de instancias y se lo restaura al finalizar la pasada. Se mantienen los índices de tala, los materiales, la frecuencia de las sombras y el manejo anterior de árboles en movimiento. Revisar esta dependencia de WebGLShadowMap al actualizar Three.
- [Pasto](../../src/three/meadow.ts). El terreno y el campo conservan su tamaño. Se saltan filas que quedan fuera de la vista incluso con relieve, viento y pisadas. Se mantiene la numeración circular de las celdas y el orden de dibujo. Las cámaras alejadas y las configuraciones fuera del margen previsto conservan el campo entero. Se descartó una variante que también recortaba columnas porque modificaba píxeles al acercar la cámara.

## Comparación del mundo 3D

Se congeló el reloj dentro de cada par. Cada fila suma nueve puntos de cámara. Se alternaron el envío del lote de sombras completo y la grilla completa frente a las dos optimizaciones. El zoom 1,35 es una prueba de acercamiento. Los casos de Cabral sirven para aislar el pasto, ya que no hay lotes del bosque en su escena inicial.

| Escena | Zoom | Triángulos sin recorte nuevo | Con recorte | Reducción |
|---|---:|---:|---:|---:|
| Inti, cámara inicial | 0,864 | 9.412.377 | 9.324.620 | 0,93 % |
| Inti | 1 | 8.856.546 | 8.729.621 | 1,43 % |
| Inti | 1,35 | 8.170.018 | 7.896.213 | 3,35 % |
| Cabral, cámara inicial | 1 | 2.781.062 | 2.741.894 | 1,41 % |
| Cabral | 1,35 | 2.598.426 | 2.412.378 | 7,16 % |

[Los 45 pares de cuadros](escritorio-imagen.jsonl) fueron idénticos en RGBA. La comparación cubre el mundo de Three en esas vistas. No comprueba todos los niveles ni superposiciones de Phaser. La lectura de píxeles se mantiene fuera del benchmark temporal.

## Repetir en modo producción

```sh
pnpm build:desktop-profile
node tools/profileDesktop.mjs --visual
node tools/profileDesktop.mjs --compare
node tools/profileDesktop.mjs --compare --reverse
```

Con Chromium de Playwright instalado, el programa sirve .tmp/desktop-profile en localhost. BUILD_DIR permite apuntar a otro directorio de compilación. Se solicita desactivar el límite de cuadros y la sincronización vertical para medir capacidad de envío. Los dibujos de World3D por segundo pueden superar la frecuencia del monitor. No son cuadros efectivamente presentados. El sonido de Chromium está silenciado.

[Comparación temporal](escritorio-tiempo.jsonl). Ocho ventanas por personaje de 1,25 segundos, cuatro con y cuatro sin recortes alternadas en orden ABBA BAAB, con 350 ms de estabilización antes de cada ventana. Se mide la vista inicial en reposo. La variante de control mantiene el mismo código de preparación y shader y desactiva únicamente los recortes. No equivale a ejecutar una compilación anterior. El campo draw incluye el envío CPU y posibles esperas del controlador. gpuMs usa consultas asíncronas de WebGL2 cada cuatro dibujos si están disponibles. Los pares representan p50 y p95 en ms, salvo calls y triangles que son recuentos. La variación entre ventanas impide deducir un porcentaje de mejora para una partida completa.


## Resultados temporales de la cámara inicial

Se repitió la medición [en orden inverso](escritorio-inverso.jsonl). Cada cifra es la mediana de ocho ventanas por variante, combinando ambas sesiones. En GPU se toma la mediana de los p50 de cada ventana. Los contadores incluyen variación de carga de la máquina, composición y espera del controlador.

| Personaje | Dibujos/s con recortes desactivados → activados | Tiempo GPU en ms, desactivados → activados |
|---|---:|---:|
| Inti | 65,85 → 63,40 | 18,42 → 17,82 |
| Cabral | 97,00 → 94,45 | 8,12 → 8,04 |

La mediana de dibujos por segundo de Cabral aumentó en la primera serie y cayó en la segunda. En Inti bajó en la primera y quedó prácticamente igual en la segunda. No atribuir un porcentaje de mejora ni de regresión global a estas pruebas. El siguiente candidato para perfilar es el costo del pase solar en el campamento y del sombreado de terreno en combate. Mantener controles de cámara y viento, medir una pelea repetible y comparar con una GPU integrada de PC antes de promover una variante.

## Ronda posterior · límites de personajes animados

Se activa en el juego para Inti, Cabral, Nahuel, habitantes y viajero. Cada hueso recibe un volumen que incluye los vértices sobre los que influye. Con la pose actual se calcula una caja que contiene la mezcla de esos vértices. Cada cámara, incluidas las seis del fogón, descarta la malla solo si queda completamente afuera. Las siluetas rojas conservan el comportamiento anterior. Los modelos con morph targets de posición o pesos incompatibles conservan el dibujo sin descarte.

Para reproducir con el navegador silenciado y sin los experimentos de pasto y bosque anteriores se usan estos comandos.

```sh
pnpm exec vite build --outDir .tmp/skin-full
BUILD_DIR=.tmp/skin-full node tools/profileDesktop.mjs --skins --visual
BUILD_DIR=.tmp/skin-full node tools/profileDesktop.mjs --skins --compare
BUILD_DIR=.tmp/skin-full node tools/profileDesktop.mjs --skins --compare --reverse
```

| Escena | Vistas | Píxeles distintos | Reducción de llamadas | Reducción de triángulos |
| --- | ---: | ---: | ---: | ---: |
| Inti | 27 | 0 | 9,98 % | 4,34 % |
| Cabral | 18 | 0 | 8,28 % | 7,80 % |

Se comparan las sumas de todas las vistas de cada escena con la misma pose por par. En el encuadre inicial de Inti el fogón procesa 9.456 triángulos de personajes frente a 48.048 sin descarte. Los 8.008 del sol siguen dentro de su cámara. En Cabral el sol pasa de 29.565 a 22.144. La prueba visual cubre posiciones y aumentos de cámara, sin recorrer todas las animaciones de combate. La prueba unitaria verifica además 50 poses de una malla sintética con dos huesos, rotación y escala no uniforme.

| FPS medios de los bloques | Inti sin / con | Cabral sin / con |
| --- | ---: | ---: |
| ABBA BAAB | 93,8 / 102,7 | 92,0 / 101,8 |
| BAAB ABBA | 69,5 / 62,9 | 103,2 / 100,1 |

Cada bloque mide 1,25 s después de 350 ms de estabilización. La segunda corrida invierte el orden y cambia el signo del efecto en ambos escenarios. Mantengo el descarte por el ahorro reproducible de envíos y geometría, con el costo adicional de calcular cajas por cámara. No se comprobó una ganancia sostenida de FPS. Los tiempos excluyen la preparación inicial de las cajas al cargar.

Datos de [imagen](personajes-visual.jsonl), [primera corrida](personajes-time.jsonl) y [orden inverso](personajes-reverse.jsonl).

## Sombras solares del bosque

La referencia ya incluye los límites de personajes. El nuevo filtro solo actúa en la cámara solar. Prolonga los bordes de la pantalla hacia el sol desde la altura mínima que usa el mapa de sombras y conserva también el volumen reflejado si hay reflejos habilitados. Mantiene el margen de viento, el de encuadre y dos diagonales de texel. Si el árbol cae, cambia su transformación o se excede el viento previsto, conserva el descarte previo. No cambia la textura de sombras, la iluminación ni las matrices de los árboles.

Con Chromium 156 y Metal en Apple M4, en el encuadre inicial de Inti la pasada solar del bosque baja de 608.318 a 434.340 triángulos (−28,60 %). El cuadro completo pasa de 1.146.181 a 972.203 y de 288 a 261 llamadas. En las 27 vistas de Inti la suma de triángulos baja 19,86 % y la de llamadas 12,11 %. Las 18 vistas de Cabral sirven de control sin bosque y no cambian esos contadores.

```sh
pnpm exec vite build --outDir .tmp/sun-check
BUILD_DIR=.tmp/sun-check node tools/profileDesktop.mjs --solar --visual
BUILD_DIR=.tmp/sun-check node tools/profileDesktop.mjs --solar --compare
BUILD_DIR=.tmp/sun-check node tools/profileDesktop.mjs --solar --compare --reverse
```

Las 45 comparaciones dieron cero píxeles distintos, también al preparar un cuadro previo por variante para que los reflejos lean el mapa correspondiente. Se verificaron cámaras fijas, sin probar saltos bruscos de cámara sobre agua. Las pruebas unitarias incluyen 12 direcciones solares y tres aumentos.

| Orden | FPS Inti sin / con | GPU Inti en ms sin / con | FPS Cabral sin / con |
| --- | ---: | ---: | ---: |
| ABBA BAAB | 213,0 / 219,7 | 6,47 / 6,04 | 219,6 / 246,4 |
| BAAB ABBA | 127,4 / 132,2 | 7,00 / 6,71 | 127,2 / 124,4 |

Los tiempos de GPU son promedios de las medianas por bloque. El control también fluctúa, por lo que la mejora de FPS observada en Inti no permite estimar una ganancia general para otras máquinas o partidas.

Datos de [imagen](sol-warm.jsonl), [tiempos](sol-time.jsonl) y [orden inverso](sol-reverse.jsonl).

## Árboles en grupos parcialmente visibles

Probé dos opciones desde la referencia con descarte solar. Medir las cajas a partir de los vértices de cada instancia al cargar redujo la suma de triángulos de Inti un 1,16 % en 27 vistas. Descarté esa variante por la escasa reducción y el recorrido adicional de vértices.

La segunda opción conserva las cajas existentes. Si el final de un grupo de árboles queda fuera del encuadre, reduce temporalmente el número de instancias enviadas. Las matrices, colores e índices siguen en el orden original. Al terminar cada dibujo se restaura el grupo entero. Cada reflejo usa su propia cámara, el sol mantiene el filtro de receptores y el fogón sigue igual. Se conserva el grupo completo si se altera la matriz de instancias, por ejemplo al caer un árbol.

| Inti en el encuadre inicial | Antes | Después |
| --- | ---: | ---: |
| Bosque fuera de las sombras | 251.972 | 208.175 |
| Bosque en la pasada solar | 434.340 | 410.941 |
| Bosque en la pasada del fogón | 5.994 | 5.994 |
| Triángulos del cuadro completo | 972.203 | 905.007 |
| Llamadas | 261 | 261 |

En conjunto se procesaron 3,55 % menos triángulos en 27 vistas de Inti. Las 18 vistas de control de Cabral no cambiaron. Las 45 comparaciones de cuadros con cámara fija y un cuadro de preparación por variante dieron cero píxeles diferentes. No cubren todos los recorridos ni todas las situaciones de combate.

```sh
pnpm exec vite build --outDir .tmp/trim-check
BUILD_DIR=.tmp/trim-check node tools/profileDesktop.mjs --trees --visual
BUILD_DIR=.tmp/trim-check node tools/profileDesktop.mjs --trees --compare
BUILD_DIR=.tmp/trim-check node tools/profileDesktop.mjs --trees --compare --reverse
BUILD_DIR=.tmp/trim-check node tools/profileDesktop.mjs --passes
```

| Orden | FPS Inti sin / con | GPU Inti en ms sin / con | FPS Cabral sin / con |
| --- | ---: | ---: | ---: |
| ABBA BAAB | 63,50 / 63,55 | 27,94 / 31,26 | 86,03 / 96,05 |
| BAAB ABBA | 100,15 / 105,05 | 14,19 / 14,03 | 125,90 / 113,40 |

Mantengo el recorte por la reducción repetible de geometría. La variabilidad del control y los tiempos de GPU en sentidos opuestos impiden afirmar una mejora estable de rendimiento.

### Diagnóstico de GPU

Medianas en ms de consultas WebGL alternando una etapa por cuadro, entre 57 y 72 muestras por etapa. La escena ya incluye las sombras y la iluminación de materiales. El costo de iluminación directa no está separado. No sumar las medianas porque se muestrean cuadros distintos y las consultas incluyen esperas del controlador.

| Etapa | Inti | Cabral |
| --- | ---: | ---: |
| Dibujo del mundo completo | 14,66 | 8,89 |
| Escena con sombras | 8,08 | 3,53 |
| Sombras | 6,96 | 1,65 |
| Bordes y materiales | 1,93 | 0,97 |
| Resplandor | 3,79 | 2,32 |
| Conversión de color | 2,30 | 1,21 |
| Acabado final | 3,97 | 1,86 |

Datos de [imagen](bosque-visual.jsonl), [tiempos](bosque-time.jsonl), [orden inverso](bosque-reverse.jsonl) y [etapas](bosque-passes.jsonl).

## Memoria de posprocesado

Se mantuvieron la conversión de color y el acabado en pasadas separadas. La conversión escribe en RGBA16F y el acabado lee desplazamientos distintos por canal. Fusionarlas sin reproducir el redondeo y el filtrado intermedios podría cambiar los colores. No se cambiaron shaders, niveles de Bloom, muestras, intensidad ni resolución.

- Las dos superficies de EffectComposer reciben exclusivamente dibujos de pantalla completa. Se elimina su profundidad. El mundo conserva su propia textura de profundidad en PixelPass.
- En Three r186 la extracción de brillo termina de leerse en el primer desenfoque horizontal. El primer desenfoque vertical puede reutilizar esa superficie RGBA16F de idéntico tamaño. Una prueba verifica el orden y que ningún dibujo lea de su propia salida al cambiar de tamaño.

En Chromium con Metal en Apple M4 y mundo a 640 × 360, WebGL informó 24 bits de profundidad por superficie antes y cero después. Con Bloom activo las texturas registradas pasaron de 41 a 40 para Inti y de 44 a 43 para Cabral. El ahorro nominal de datos por superficie es de 640 × 360 × 3 bytes de profundidad, más 320 × 180 × 8 bytes por la única textura de Bloom eliminada. El total es 1.843.200 bytes (1,76 MiB) de almacenamiento lógico. El uso físico depende de alineación, formato interno y controlador. El ahorro corresponde a recursos residentes, no a una transferencia por cuadro.

```sh
pnpm exec vite build --outDir .tmp/post-check
BUILD_DIR=.tmp/post-check node tools/profileDesktop.mjs --post --visual
BUILD_DIR=.tmp/post-check node tools/profileDesktop.mjs --post --visual --odd
BUILD_DIR=.tmp/post-check node tools/profileDesktop.mjs --post --compare
BUILD_DIR=.tmp/post-check node tools/profileDesktop.mjs --post --compare --reverse
```

Se comparó cada cambio por separado y en conjunto con la versión anterior, en 45 vistas a 640 × 360 y otras 45 con las superficies redimensionadas a 853 × 481. Se alternaron tres niveles de furia y, en la segunda resolución, Bloom activo e inactivo. Las 270 comparaciones resultaron idénticas píxel por píxel. Se prueba la composición en posiciones fijas y en el navegador medido, sin cubrir todas las animaciones ni todos los controladores.

| Orden | FPS Inti sin / con | GPU Inti en ms sin / con | FPS Cabral sin / con | GPU Cabral en ms sin / con |
| --- | ---: | ---: | ---: | ---: |
| ABBA BAAB | 234,83 / 235,25 | 6,36 / 6,64 | 289,85 / 289,15 | 3,37 / 3,28 |
| BAAB ABBA | 193,15 / 207,60 | 5,78 / 6,68 | 207,25 / 199,05 | 3,72 / 4,08 |

Para aislar los efectos se ejecutó además `BUILD_DIR=.tmp/post-check node tools/profileDesktop.mjs --post --compare --split-post`. Cada una de las cuatro variantes ocupa una vez cada posición en cuatro bloques. Se informa el promedio de FPS por intervalo y el promedio de las medianas del tiempo de GPU. Los tiempos corresponden al dibujo del mundo completo.

| Variante | FPS Inti | GPU Inti (ms) | FPS Cabral | GPU Cabral (ms) |
| --- | ---: | ---: | ---: | ---: |
| Referencia | 117,10 | 14,13 | 136,35 | 8,08 |
| Solo profundidad | 118,95 | 12,73 | 141,10 | 6,74 |
| Solo reutilización en Bloom | 118,45 | 12,98 | 141,85 | 7,62 |
| Ambas | 123,90 | 12,36 | 140,40 | 6,22 |

Se mantienen ambas por el ahorro de almacenamiento. Las variaciones entre corridas, incluidos tiempos de GPU más altos con ambas en las dos primeras mediciones de Inti, impiden concluir que aumenten los FPS de forma sostenida.

Datos de [imagen](post-visual.jsonl), [tamaño impar](post-odd.jsonl), [tiempos](post-time.jsonl), [orden inverso](post-reverse.jsonl) y [cuatro variantes](post-split.jsonl).

## Atmósfera, sombras y brillos de personajes

Se descartaron dos experimentos. Al omitir las operaciones de humo y penumbra con aporte nulo, una de las 27 vistas de Inti presentó un píxel diferente. Se mantuvo el shader original ante esa diferencia, sin atribuirla a una causa concreta. La reutilización de los cuatro valores de ruido por celda de niebla coincidió en las 45 vistas pero no redujo el tiempo de la pasada final en ninguna de las cuatro mediciones.

| Pasada final, GPU en ms | Inti antes / con caché | Cabral antes / con caché |
| --- | ---: | ---: |
| ABBA BAAB | 1,270 / 1,315 | 1,020 / 1,022 |
| BAAB ABBA | 1,350 / 1,458 | 1,297 / 1,365 |

En estas pruebas los tiempos de GPU corresponden únicamente al acabado final. Se conservan las mediciones de [la diferencia visual](aire-descartado.jsonl), [la niebla](niebla-visual.jsonl), [tiempos](niebla-time.jsonl) y [orden inverso](niebla-reverse.jsonl).

### Brillos de personajes

Probé evitar el cálculo de la dirección media para luces con intensidad inferior a 0,18 o incidencia inferior a 0,05. En el shader de personajes esos valores no pueden activar el brillo ni el destello metálico. La variante solo está disponible en la herramienta de pruebas. Al ejecutar `--lights` se genera una compilación temporal con acceso a los shaders de Three para alternar las dos versiones.

```sh
node tools/profileDesktop.mjs --lights --visual
node tools/profileDesktop.mjs --lights --visual --odd
node tools/profileDesktop.mjs --lights --compare
node tools/profileDesktop.mjs --lights --compare --reverse
```

Las 45 vistas a 640 × 360 y las 45 a 853 × 481 coincidieron píxel por píxel. En la segunda serie se alternaron las lámparas y se usaron nueve intensidades de luz solar blanca, incluidas las próximas a 0,18 y 0,25. La comparación es de cuadros fijos de Inti y Cabral en Chromium 156 sobre Apple M4. Los tiempos de GPU que siguen corresponden al dibujo del mundo completo.

| Orden | FPS Inti antes / prueba | GPU Inti (ms) | FPS Cabral antes / prueba | GPU Cabral (ms) |
| --- | ---: | ---: | ---: | ---: |
| ABBA BAAB | 101,90 / 105,13 | 15,26 / 13,37 | 106,43 / 111,95 | 7,35 / 7,43 |
| BAAB ABBA | 107,20 / 104,93 | 11,94 / 14,77 | 127,48 / 122,33 | 7,45 / 8,43 |

La mejora de FPS se invirtió en ambos personajes. Se conserva el shader original. El JavaScript principal de producción coincide byte por byte con el generado al terminar la ronda de posprocesado.

Resultados de [imagen](brillo-visual.jsonl), [intensidades](brillo-odd.jsonl), [tiempos](brillo-time.jsonl) y [orden inverso](brillo-reverse.jsonl).

## Combate con 12 soldados adicionales

Se usó el generador de soldados del juego en un navegador aislado, con semilla 1810 durante la aparición. Se espera 650 ms para que entren en acción. Las posiciones finales pueden variar entre corridas. En las comparaciones por pares se usa la misma pose, cámara, iluminación y tiempo. Se alternan tres variantes respecto de la referencia.

- **Soldados.** Los realistas usan límites por pose como los protagonistas. Los clones tienen cajas independientes. La prueba inicial compartía radios entre clones idénticos al cargarlos. Se retiró esa caché al dejar esta opción solo en el perfil experimental. La silueta roja conserva su comportamiento.
- **Vegetación.** Se calcula una caja de los actores seleccionados en coordenadas del mundo, extendida 43 unidades (42 de contacto máximo más una de margen). Fuera de ella se evita buscar el actor más cercano en cada vértice. El jugador y las huellas mantienen sus cálculos. La referencia agranda la caja para forzar el recorrido de todos los actores, por lo que conserva el costo de comprobar la caja.
- **Ambas.** Se aplican los dos cambios.

En las 27 vistas de Inti y 18 de Cabral, cada una con las tres variantes, se observaron cero píxeles distintos. En el encuadre inicial de Inti, las llamadas pasaron de 671 a 623 y los triángulos de 1.172.495 a 1.057.679. En Cabral ese encuadre mantuvo 379 llamadas y 399.515 triángulos. En la suma de vistas, la geometría bajó 12,97 % en Inti y 3,81 % en Cabral.

```sh
pnpm exec vite build --mode combat-profile --outDir .tmp/combat-check
BUILD_DIR=.tmp/combat-check node tools/profileDesktop.mjs --combat --visual
BUILD_DIR=.tmp/combat-check node tools/profileDesktop.mjs --combat --compare
BUILD_DIR=.tmp/combat-check node tools/profileDesktop.mjs --combat --compare --reverse
BUILD_DIR=.tmp/combat-check node tools/profileDesktop.mjs --live
BUILD_DIR=.tmp/combat-check node tools/profileDesktop.mjs --live --reverse
```

### Rendimiento

En la prueba de dibujo se pausa la simulación de personajes dejando que el viento y la luz sigan animados. Se promedian cuatro bloques de 1,25 s por variante. Los pares indican FPS y el promedio del percentil 95 del intervalo entre cuadros en ms. Menos ms es mejor. La velocidad de la máquina varió mucho entre las dos corridas. Solo se comparan variantes dentro de la misma corrida.

| Escena y orden | Referencia | Soldados | Vegetación | Ambas |
| --- | ---: | ---: | ---: | ---: |
| Inti directo | 188 / 7,30 | 190 / 6,95 | 202 / 6,40 | 200 / 7,68 |
| Inti inverso | 59 / 21,73 | 63 / 20,63 | 66 / 20,58 | 53 / 25,93 |
| Cabral directo | 159 / 9,18 | 159 / 9,28 | 166 / 9,25 | 171 / 8,68 |
| Cabral inverso | 71 / 18,48 | 82 / 15,90 | 81 / 15,30 | 80 / 15,23 |

Con la partida en marcha se alternan bloques de 12 cuadros en secuencias ABBA y BAAB durante 2,4 segundos y se consideran ciclos completos. Las situaciones cambian entre bloques. El percentil 95 de Inti con ambos cambios pasó de 23,8 a 24 ms y de 20,3 a 23 ms. En Cabral pasó de 21,5 a 20,2 ms y de 22,9 a 19,5 ms. En la primera corrida se observaron pausas de 753,7 y 419 ms con ambas opciones, ausentes en la segunda. La prueba no permite identificar su origen. Se dejó el descarte de soldados restringido a la compilación experimental.

Datos de [imagen](combate-visual.jsonl), [dibujo](combate-time.jsonl), [orden inverso](combate-reverse.jsonl) y [combate en marcha](combate-vivo-a.jsonl) en [ambos órdenes](combate-vivo-b.jsonl).

### Vegetación por separado

Con el descarte de soldados desactivado se repitieron las 45 vistas sin diferencias visuales. En las partidas cortas de 2,4 s el percentil 95 de Inti pasó de 20,3 a 20,8 ms y de 22,6 a 24,1 ms, y el de Cabral de 16,3 a 17,9 ms y de 20,9 a 19,8 ms. Por la variación entre corridas se amplió la ventana a 9,6 s. En esa prueba se repone la vida del jugador en la página de prueba para observar varios ciclos de ataques. La semilla controla la aparición inicial de enemigos y el resto de la simulación sigue funcionando en tiempo real. Los intervalos incluyen lógica del juego, dibujo y esperas del navegador.

```sh
pnpm exec vite build --mode wind-profile --outDir .tmp/wind-check
BUILD_DIR=.tmp/wind-check node tools/profileDesktop.mjs --combat --wind-only --visual
BUILD_DIR=.tmp/wind-check node tools/profileDesktop.mjs --live --wind-only
BUILD_DIR=.tmp/wind-check node tools/profileDesktop.mjs --live --wind-only --reverse
BUILD_DIR=.tmp/wind-check node tools/profileDesktop.mjs --live --wind-only --sustained
BUILD_DIR=.tmp/wind-check node tools/profileDesktop.mjs --live --wind-only --sustained --reverse
```

| Combate sostenido | Cuadros por variante | Mediana antes / prueba en ms | Percentil 95 antes / prueba en ms | Cuadros sobre 16,67 ms antes / prueba |
| --- | ---: | ---: | ---: | ---: |
| Inti directo | 336 | 15,1 / 14,4 | 18,5 / 19,5 | 89 / 70 |
| Inti inverso | 360 | 13,0 / 14,5 | 18,9 / 18,5 | 68 / 83 |
| Cabral directo | 408 | 11,6 / 11,6 | 14,8 / 14,9 | 3 / 5 |
| Cabral inverso | 384 | 12,3 / 12,7 | 15,2 / 15,7 | 3 / 6 |

En 1.488 cuadros por variante quedaron 163 sobre el presupuesto de 60 FPS antes y 164 en la prueba. El resultado no respalda activar la optimización en producción. Tanto el descarte de soldados como el cálculo acotado de la vegetación quedan solo para pruebas. El perfil de vegetación excluye el descarte de soldados.

Datos de [imagen](vegetacion-visual.jsonl), combate corto [directo](vegetacion-live-a.jsonl) e [inverso](vegetacion-live-b.jsonl) y combate sostenido [directo](vegetacion-long-a.jsonl) e [inverso](vegetacion-long-b.jsonl).

## Tirones al aparecer los soldados y disparar

Se instrumentó Chromium con GPU y audio silenciado a 1920 × 1080. El ensayo abre una página independiente por protagonista, espera que se oculte la carga, deja estabilizar la escena durante 1,6 s y registra 500 ms antes de generar 12 realistas con semilla 1810. Durante los 6,2 s siguientes la partida sigue activa y el jugador recupera la vida en cada cuadro. La herramienta no cambia los ajustes del juego instalado.

```sh
pnpm exec vite build --outDir .tmp/stall-final
node tools/profileStalls.mjs
node tools/profileStalls.mjs --verify
```

Para medir otra compilación se usa `BUILD_DIR=ruta node tools/profileStalls.mjs`. La salida es JSONL, un registro por protagonista. `quantiles` incluye mediana, p95, p99 y máximo del intervalo entre inicios consecutivos de dibujo, en ms. Los eventos de WebGL incluyen siempre los enlaces y las consultas de diagnóstico que tardan al menos 3 ms. Las mediciones anidadas se superponen y no se deben sumar. `readyMs` abarca la navegación hasta detectar que el juego está listo. Las comparaciones de imagen se hacen en una ejecución separada para evitar que la lectura de píxeles distorsione los tiempos.

### Diagnóstico y cambios activos

- En el caso extremo de Inti, un cuadro de 2.259 ms al entrar los soldados incluyó esperas de 305, 591, 631, 184 y 417 ms en consultas de WebGL a programas de sombra y de materiales. Durante el primer disparo otro cuadro de 987 ms incluyó 813 ms en la consulta del material del humo. Las pausas de la ronda previa no tenían este registro detallado y no se les puede atribuir una causa individual retrospectivamente.
- Three.js distingue los programas por luces activas y espacio de color. Ahora el primer cuadro, todavía cubierto por la carga, prepara los materiales con las luces reales y el destino de dibujo correspondiente. Una copia del modelo prepara las variantes del soldado, del aviso de disparo y de sus sombras sin insertarse en la escena. Solo adelantar el enlace dejó una espera de 71,7 ms en la primera sombra de Inti. Se adelanta también la primera consulta de uniformes y atributos después del primer dibujo, manteniendo el diagnóstico de errores.
- Las copias del mismo modelo reutilizan la longitud de paso de cada clip. La velocidad, pose y animación continúan siendo individuales. El cálculo inicial del volumen para ordenar la silueta roja aprovecha el del cuerpo cuando coinciden geometría, esqueleto y transformación. El volumen se copia y las actualizaciones siguientes son independientes. En los 12 soldados se pasó de 24 a 12 cálculos.
- La verificación de imagen compara los volúmenes de las siluetas contra el cálculo independiente en seis poses y tres aumentos para cada protagonista. Las 36 comparaciones fueron idénticas y la longitud de paso coincidió con el muestreo individual para los 24 soldados entre las dos escenas. Esta prueba no cubre todas las variantes de enemigo ni todos los dispositivos.

### Resultados de la versión normal

Se compararon cinco corridas anteriores (a, b, d, g, j) y tres finales (h, i, k) por protagonista. Las intermedias c, e y f sirven para aislar la preparación de programas. Por la variación entre ejecuciones se informan todos los máximos y la mediana de esos máximos, no una proyección de FPS.

| Escena | Máximos anteriores (ms) | Máximos finales (ms) | Mediana de máximos antes / después |
| --- | --- | --- | --- |
| Inti | 123,3 · 125,3 · 164,4 · 2.259 · 127,8 | 77,6 · 57,8 · 109,4 | 127,8 / 77,6 |
| Cabral | 48,4 · 49,1 · 65,8 · 364,3 · 76,6 | 41,9 · 57,8 · 54,2 | 65,8 / 54,2 |

En cada corrida anterior hubo 9 enlaces nuevos en Inti y 4 en Cabral. En las seis mediciones finales no se registraron enlaces nuevos ni consultas de diagnóstico de programas de 3 ms o más durante el combate. Persisten picos al entrar los soldados. En la última corrida de Inti, el cálculo de 12 volúmenes aún consumió 48,5 ms en total.

La última comparación consecutiva (j / k) dio 2.259 / 2.316 ms de carga para Inti y 3.477 / 3.200 ms para Cabral. Parte del trabajo ahora sucede durante la carga. El ruido entre ejecuciones impide aislar su costo de inicio con precisión. Los tiempos son específicos del navegador y equipo probados e incluyen el costo de la instrumentación.

[Registro de todas las corridas y verificaciones](tirones.jsonl)

## Primera aparición de una oleada

Se midieron dos cambios desde la versión que ya precalienta los programas de WebGL. El primero calcula la matriz de cada hueso una sola vez para el volumen de la primera pose. Conserva la precisión y el orden de las operaciones de Three.js y deja las mediciones posteriores y los modelos con morph targets de posición a cargo del motor. El segundo prepara copias nuevas del fusilero común, con materiales y esqueletos propios, sin agregarlas a la escena. Como máximo prepara una por actualización con delta menor a 25 ms en la que no se creó ningún soldado. No recicla personajes que ya hayan aparecido ni reutiliza su estado de combate.

Se eligieron 12 copias como límite por la oleada de prueba. Hay un costo de memoria de CPU por las copias en espera. No se mide directamente en estos ensayos. Si faltan modelos se crean en el mismo cuadro. Los otros tipos de tropa usan sus modelos específicos.

### Operaciones de CPU aisladas

La opción `--waves` pausa el juego y forma ocho oleadas con los mismos 12 actores por protagonista. Alterna el orden entre creación directa y reserva, y entre cálculo de volumen original y optimizado sobre las mismas poses. Los resultados son medianas en ms. La creación incluye la actualización inicial de las figuras. No se incluye el tiempo de reponer la reserva en la medición de aparición.

| Escena | Crear directamente | Con reserva | Volúmenes originales | Con matrices por hueso |
| --- | ---: | ---: | ---: | ---: |
| Inti | 13,35 | 7,00 | 19,50 | 6,55 |
| Cabral | 9,15 | 5,50 | 18,05 | 4,90 |

La mediana por actualización al reponer la reserva fue de 0,4 ms para Inti y 0,3 ms para Cabral. Se observó un máximo aislado de 14,2 ms en Inti. Estas cifras describen el costo de tareas concretas, no los FPS. Los volúmenes de las 192 figuras coincidieron exactamente. Se verificaron también 72 pares de imágenes de las siluetas en combate con 12 y 16 soldados, sin diferencias, y se comprobó que los 16 se crearan en la primera actualización incluso con solo 12 preparados.

```sh
pnpm exec vite build --outDir .tmp/stall-final
node tools/profileStalls.mjs
node tools/profileStalls.mjs --waves
node tools/profileStalls.mjs --verify
node tools/profileStalls.mjs --verify --overflow
```

### Partida en marcha

Se registró el intervalo más largo en ms de cada corrida completa de 12 soldados. En la primera serie se midió la referencia, luego solo las matrices por hueso y finalmente ambos cambios. En la segunda serie se probaron ambos cambios y después la referencia. Las corridas usan páginas y simulaciones independientes.

| Escena | Primera referencia | Solo matrices | Ambos cambios | Ambos, orden inverso | Referencia, orden inverso |
| --- | ---: | ---: | ---: | ---: | ---: |
| Inti | 18,9 | 18,8 | 42,6 | 46,0 | 71,1 |
| Cabral | 22,5 | 23,7 | 23,6 | 47,2 | 49,1 |

La primera serie empeoró y la segunda mejoró. También cambió el ritmo general de la máquina. En Inti la mediana del intervalo entre cuadros de la referencia pasó de 4,5 a 10,3 ms entre las dos series. Se mantienen los cambios por la reducción de trabajo de CPU en el instante de aparición, medida con las mismas poses y alternando variantes. No se comprobó una reducción estable del peor cuadro de la partida.

[Datos de las dos series, las mediciones aisladas y las verificaciones de siluetas](oleadas.jsonl)

### Resistencia y retiro de enemigos

En Chromium 156 a 1920 × 1080, Inti con vida repuesta, cámara fija y 12 realistas, antes de corregir el retiro de soldados. En 1200,51 segundos reales hubo 72 034 dibujos, 2857 llamadas a volley y ningún intervalo entre dibujos mayor a 50 ms. Máximo de 36,8 ms. En los 80 cortes de 15 segundos se registraron 54 texturas, 58 a 60 geometrías y 69 programas. El heap JS osciló entre 51,09 y 110,72 MiB. Son contadores de Three y de JS, sin estimación de VRAM ni medición del instante de presentación de la pantalla. En resistencia.jsonl los vectores de tiempos indican mediana, p95, p99 y máximo en ms.

En retiro.jsonl la primera línea mide el problema y la segunda la corrección. Con el bucle detenido se dibujaron 25 grupos de 12 realistas reutilizando los actores de simulación y renovando sus figuras 3D. El contador tras el retiro pasó de 53 a 341 en la primera prueba. Con la corrección volvió a 41 en cada ciclo y se observaron 300 eventos de liberación de texturas de huesos. En la segunda corrida se congeló además la hora de los efectos para comparar los canales RGBA de cada grupo con el primero. No hubo diferencias. La prueba no compara capturas de dos versiones ni mide FPS. No se estableció que la fuga causara los tirones.

```sh
pnpm exec vite build --outDir .tmp/memory-final
BUILD_DIR=.tmp/memory-final node tools/profileEndurance.mjs
BUILD_DIR=.tmp/memory-final node tools/profileEndurance.mjs --cycles
```

Para estimar descargas móviles antes de sincronizar Capacitor, ejecutar `pnpm build:mobile` y `node tools/mobileDelta.mjs`. Compara por ruta y SHA-256 con las copias locales de ambas plataformas, omitiendo el puente Cordova. Suma el menor tamaño entre original y gzip por archivo modificado. No incluye manifiesto, firma, cabeceras ni transporte. Para comparar contra otra versión usar `node tools/mobileDelta.mjs rutaNueva rutaAnterior`.

### Combate de Inti en el Galaxy A15

En la WebView del SM-A155M se detuvo la simulación en una partida de prueba y se dibujaron un realista, dos chonchones, la salida del área del Arrayán, un disparo, la barra de vida, el corte y seis ciclos de orbes y rayos. El cambio de área se provocó pasando al árbol una posición fuera de su radio, con la cámara fija. Los tiempos miden la llamada a View.draw en el hilo principal, incluidas esperas del controlador. Son muestras individuales, sensibles a la caché y a la temperatura. No miden FPS sostenidos ni el tiempo de presentación de pantalla.

En combate-a15.jsonl las corridas before y after registran 52 y 0 llamadas a linkProgram después de cargar. El árbol conserva dos luces con intensidad cero fuera de alcance. Los materiales del tronco y la barra se preparan durante la carga. La tercera corrida compara la misma pose con el grupo oculto como antes o con materiales recién clonados. Las cinco lecturas RGBA coincidieron. Esa comparación provoca compilaciones de forma intencional y queda fuera de los tiempos.

Para repetir la prueba en Chromium local usar `pnpm build:mobile`, `node tools/profileSpells.mjs` y `node tools/profileSpells.mjs --visual`. Para el control usar `BUILD_DIR=ruta-anterior node tools/profileSpells.mjs --baseline`.

### Cortes rectos en la niebla del Galaxy A15

En el A15, en el bosque de Inti cerca de (5061, 523), el ruido del pase final tenía cortes verticales y horizontales. Para aislarlos, en una captura de diagnóstico con resolución 538 × 257 y tiempo fijo de 100 s se sustituyó solo la escritura final de color del shader por esta expresión en escala de grises.

```glsl
gl_FragColor = vec4(vec3(noise(vec2((block.x - 269.) * 1.8 + 5059.8 - time * 9., block.y * 4.) * vec2(.004,.009))), 1.);
```

En la WebView del teléfono, la mayor diferencia horizontal entre dos píxeles vecinos pasó de 119 a 3 niveles sobre 255 al sumar las esquinas en coordenadas enteras antes de convertirlas para el hash. Es una medición del ruido aislado. En el juego se mantienen las capas, la densidad, el movimiento y el tramado. Para verificar en otro equipo conviene repetir la prueba en su GPU, ya que el defecto depende del compilador del shader.
