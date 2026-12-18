# Recursos y memoria de 1810 en celulares

El primer experimento es volver a iniciar Inti varias veces dentro del mismo documento y contar contextos WebGL vivos. El segundo es separar el material de producción artística del paquete que recibe el jugador. Afectan problemas distintos, estabilidad en sesiones largas y tamaño de instalación.

## Alcance y reproducción

Código revisado en `373e6a2`. Se ejecutó `python3 docs/optimizacion/inventario.py` desde la raíz sobre el `dist` local disponible, sin alterar el juego. Para repetir con un artefacto fresco, ejecutar antes `pnpm build` en un checkout de prueba. El script usa Python 3.8+ sin paquetes, lee cabeceras PNG, JSON interno de GLB y compara GLB con el contenido descomprimido de los BIN. La lista de sprites se extrae de patrones de código del checkout y puede requerir ajustes si cambian los constructores. La compilación local puede incluir archivos ajenos a Git. Las cifras son medidas de archivos y estimaciones por formato. La descarga efectiva, los recursos residentes, la memoria máxima y los FPS requieren medición en ejecución.

## P2 · Acotar la vida de los mundos

1. [GameScene.ts](../../src/scenes/GameScene.ts#L624) solicita `crossroads(preview)` al iniciar Inti en el recorrido normal. [intiRun.ts](../../src/world/maps/intiRun.ts#L75) construye un objeto de mapa nuevo. Las salas dentro de esa partida comparten el mapa.
2. [World3D.of](../../src/three/world3d.ts#L168) busca por identidad en un Map de módulo. Cada nueva identidad retiene el mundo, su escena y sus recursos. [View](../../src/three/view.ts#L57) además registra cada vista en un Set estático, crea un WebGLRenderer, agrega su canvas al DOM y monta un compositor. Un WeakMap aislado dejaría intactas las otras referencias.
3. La cadena implica retención si se vuelve a crear esa escena sin recargar el documento. Medir primero qué recorridos reales vuelven a entrar en create. No extrapolar a cada muerte o sala. Comparar diez entradas Inti → selección → Inti con diez de Cabral, sin recargar. Si el menú recarga, separar ese caso y probar reinicios en un arnés. Anotar a la misma altura de la partida los canvas en #world, vistas y mundos creados y liberados, contextos perdidos, renderer.info.memory por vista y memoria del proceso. Mantener constante la calidad y dejar estabilizar cargas.
4. Probar una única vista reutilizable por modo, héroe y variante de mapa, separando layout estable de estado mutable. Validar que no sobrevivan objetivos, huellas, enemigos, luces, callbacks ni estado del viajero. Si no es seguro reutilizar, definir destrucción explícita, desregistrar la vista y cancelar cargas tardías. Liberar compositor, pases, render targets, geometrías, materiales, texturas y esqueletos al perder su último dueño. Un recurso compartido requiere contar usuarios. Exigir meseta después del calentamiento, sin crecimiento de contextos en las últimas cinco repeticiones y sin pérdida de contexto.

## P0 · Empaquetar el contenido jugable

| Inventario local sin impresión 3D | Archivos | MiB |
|---|---:|---:|
| Total | 1665 | 578,39 |
| GLB | 351 | 318,04 |
| PNG | 1012 | 202,35 |
| BIN | 68 | 25,08 |
| WebP | 101 | 10,72 |
| MP3 | 2 | 4,81 |

[Vite](../../vite.config.ts) copia assets como publicDir. La exclusión de impresión de [Cloudflare](../../assets/.assetsignore) no filtra por sí sola una aplicación empaquetada desde dist. El script identifica **587 archivos por 339,86 MiB para revisar** en carpetas anims, tripo, referencia y vistas, giros y comparaciones de modelos. Es una clasificación por nombre que se solapa con las extensiones anteriores. Existe al menos una dependencia real en ese conjunto. [poseidoFigure.ts](../../src/three/poseidoFigure.ts#L20) carga agonia y salto directamente de apestado/3d/anims. Evitar borrar carpetas completas.

Preparar una salida móvil separada por lista explícita de recursos, validada por registros de solicitudes de la compilación de producción. Cubrir ambos héroes, interiores, ramas y jefes, invocaciones, derrota, victoria, duelo si se distribuye, menús y sonidos. Enumerar también rutas construidas dinámicamente que no salieron en las pruebas. Conservar los originales en el repositorio. Instalar sin caché, desconectar la red y comprobar cada flujo, incluyendo la primera apertura. Fallar el empaquetado ante referencias faltantes. Medir el paquete firmado comprimido y el espacio instalado por separado.

[packedModels.ts](../../tools/packedModels.ts) mantiene originales para compatibilidad web. Hay 68 GLB por 37,10 MiB con copias gzip de 25,08 MiB. [loadModel.ts](../../src/three/loadModel.ts#L22) elige gzip cuando hay DecompressionStream y reintenta el original ante error. Para móvil comparar originales locales sin generar BIN contra BIN con decodificador garantizado y recuperación ante corrupción. Medir tiempos de lectura, descompresión, parseo y primer cuadro. Preferir originales si el paquete ya comprime eficientemente. En actualizaciones por hash distribuir una representación por versión y conservar la anterior hasta confirmar el arranque.

## P1 · Precarga Phaser y escenarios 3D

[GameScene.preload](../../src/scenes/GameScene.ts#L545) carga ambos héroes en desarrollo o duelo y un kit en producción individual. También solicita siempre las cuatro familias siguientes, personas, decorado y objetos. El mapa elegido en esa etapa puede diferir del construido después por crossroads.

| Hojas detectadas | PNG únicos | MiB en archivos | MiB RGBA8 base |
|---|---:|---:|---:|
| Realista | 12 | 0,108 | 3,09 |
| Chonchón | 6 | 0,031 | 0,80 |
| Nahuel | 4 | 0,047 | 1,17 |
| Tropa | 13 | 0,163 | 3,25 |
| Inti, literales de machi/data | 45 | 0,254 | 10,69 |
| Cabral, constructores de machi/data | 35 | 0,288 | 10,94 |

RGBA8 se estima como ancho × alto × 4 por imagen única, sin mipmaps, copias ni alineación. Las cuatro familias comunes suman 8,31 MiB estimados. La contribución efectiva depende del backend Phaser, decodificación y caché. Verificar la dependencia de frames para dimensiones, física, animaciones, colisiones y sustitución visual antes de prescindir de hojas. [GameScene.ts](../../src/scenes/GameScene.ts#L656) mantiene parte de la disposición 2D por las colisiones. Ensayar precarga por héroe y encuentro frente al control. Exigir igualdad de animaciones y colisiones, sin texturas ausentes ni tirones al primer ataque. Registrar el pico de memoria y tiempo hasta que se puede jugar, con caché fría y caliente.

## P1 · Coste de modelos

El script inspecciona las mallas declaradas, sin multiplicar instancias ni pasadas. En los GLB animados de primer nivel hay diferencias grandes en primitivas para cantidades similares de triángulos.

| GLB animado | Primitivas | Triángulos | PNG internos de 512² |
|---|---:|---:|---:|
| Inti | 3 | 2484 | 3 |
| Cabral | 12 | 2741 | 1 |
| Realista | 10 | 2660 | 1 |
| Roca | 11 | 2719 | 1 |
| Chonchón | 1 | 2472 | 1 |

- En una oleada medir llamadas por personaje con y sin sombras. Ensayar fusionar primitivas compatibles del Realista antes de reducir geometría. [figure.ts](../../src/three/figure.ts#L72) distingue materiales por nombre, tratamiento de luz y cara, así que preservar esas diferencias y las partes móviles. Revisar armas, esqueletos, fogonazos y siluetas en capturas equivalentes.
- El cargador comparte bytes mientras dura la descarga gzip, pero cada consumidor parsea por separado. Contar parseos repetidos por URL en [people.ts](../../src/three/people.ts#L105) y al alternar mundos. Si se repiten, replicar el patrón de [realista.ts](../../src/three/realista.ts#L233) con plantilla y SkeletonUtils.clone, clips compartidos, esqueleto propio y materiales aislados cuando cambian al recibir daño. Acotar la caché al conjunto activo y desalojar promesas rechazadas.
- Comprobar generateMipmaps de mapas y emisivos al cambiar el filtro a NearestFilter en figure.ts. El GLTFLoader instalado fija ese indicador antes de la sustitución del filtro y WebGLTextures consulta el indicador por separado. Para una textura RGBA8 de 512² el nivel base cuesta 1 MiB y la cadena completa suma unos 0,33 MiB extra. Desactivar sólo cadenas generadas y nunca muestreadas, antes del primer uso. Comparar parpadeo y detalle a distancia. Si queda presión por texturas, probar compresión GPU en un grupo de alto consumo y medir tiempo de transcodificación en frío antes de extenderla.

Los conteos de objetos de Three sirven para detectar crecimiento. Para atribuir bytes hay que incluir ambos motores, buffers, audio, DOM y memoria del proceso gráfico. Informar por separado pico transitorio de carga y nivel estable tras entrar en la misma escena.

### Resultado del experimento de mipmaps

Se desactivó la generación de niveles secundarios de texturas de color y emisión que usan NearestFilter en figure.ts. HUD3D solicita explícitamente filtrado suave y conserva los mipmaps de su textura. El test `pnpm exec vitest run tests/figureTextures.test.ts` procesa GLB locales con GLTFLoader, simula la decodificación de píxeles y suma los niveles configurados según las dimensiones de las cabeceras PNG. En Inti, Cabral, Apestado y Realista juntos la prueba pasó de **2.446.668 bytes a 0 bytes de niveles extra**, equivalentes a 2,33 MiB si las siete texturas estuvieran residentes en RGBA8. El cálculo excluye el nivel base, idéntico en ambos casos. Se verificó por separado el filtrado del HUD de Inti. Queda medir la asignación real del controlador gráfico y comparar capturas en los dispositivos objetivo.
