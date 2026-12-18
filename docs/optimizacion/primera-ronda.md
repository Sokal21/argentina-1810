# Primera ronda de optimizaciones

[Mediciones por etapa](primera-ronda.json) en Chromium 156 sobre Apple M4, con pantalla táctil emulada de 390 × 844. Los casos temporizados descartan 2 s y registran 4 s. Son pruebas locales cortas. Las mediciones de dibujos se toman en World3D.draw y no incluyen el compositor del sistema.

| Cambio aislado | Antes | Después |
|---|---|---|
| Cabral, límite 30 | 91 dibujos, p95 50,9 ms | 121 dibujos, p95 34,1 ms |
| Inti, límite 30 | 91 dibujos, p95 51 ms | 120 dibujos, p95 33,8 ms |
| Inti, sexta sala con cuatro chonchones | 25 cuerpos, 25 colliders, 147 hijos | 5 cuerpos, 5 colliders, 47 hijos |
| Inti, suma de siete vistas en alta | 8.220.984 triángulos | 7.516.252 (−8,57 %) |
| Inti, siete vistas sin sombras | 2.341.529 triángulos | 2.094.381 (−10,55 %) |
| Archivos para distribución local | 623,94 MiB en el directorio web completo | 92,04 MiB en el directorio móvil |

## Qué protege la estética

- El reloj del nivel 4 usa plazos de tiempo de pantalla y conserva la acumulación de Phaser. No cambia el paso de animación explícito ni el dibujo. Hay una dependencia interna de Phaser 3.90 en _limitRate. Volver a ejecutar tests/framePacing.test.ts al actualizarlo. El simulador cadencia.cjs del informe inicial sigue midiendo Phaser sin corregir.
- Al pasar de sala se retiran los overlaps y objetos de los enemigos salientes. La prueba fuerza seis entradas y procesa la cola de bajas con postUpdate. Falta una partida completa que incluya guardianes, jefes y transiciones naturales.
- En el bosque, tras la prueba esférica habitual, se descartan lotes por caja expandida para viento y contacto. Si cambia la matriz de instancias, la transformación del lote o se supera la intensidad prevista, se conserva la prueba anterior. Siguen activos los mapas de sombras originales, la actualización del fuego y todos los efectos de cada perfil.
- La prueba de imagen dibuja dos veces el mismo estado con reloj congelado. Alterna la prueba original de Three y el descarte nuevo. Lee el búfer RGBA del mundo 3D antes de que el navegador lo componga con la interfaz. En web se compararon 28 pares y en móvil otros 28, sin diferencias. Por cada compilación, 14 son de Inti con árboles y 14 son controles de Cabral sin esos lotes. Siete encuadres por nivel, no una partida entera. El ahorro de geometría no equivale a la misma reducción de tiempo de GPU.
- El modo mobile genera solo el juego y copia modelos y arte originales. Se quitaron copias gzip adicionales y material de producción. El primer filtro dejó 301,44 MiB. Tras revisar conceptos, vistas de edificios y subcarpetas de artistas, quedaron 601 archivos de recursos idénticos byte a byte al original y cinco archivos generados. No se borró ninguna fuente. El directorio web incluye impresión 3D que Cloudflare ya excluye. Estos números no representan el tamaño de descarga de las tiendas.

El paquete final inició ambas partidas desde título y selección, con calidad 0 y 4. En mediciones separadas del nivel 4 hubo 120 dibujos por héroe y p95 de 34,5 y 34,6 ms. Los contadores de salas se mantuvieron estables. Revisar todas las rutas de carga dinámica antes de distribuir y probar en equipos Android e iOS durante 20 minutos. El paquete todavía es una compilación web local para integrar en Capacitor.

## Repetir

```sh
pnpm test
pnpm build
LEVELS=4,3 node tools/profileMobile.mjs
node tools/profileMobile.mjs --rooms
LEVELS=0,3 node tools/profileMobile.mjs --forest
pnpm build:mobile
BUILD_DIR=.tmp/mobile LEVELS=0,4 node tools/profileMobile.mjs --menu --forest
BUILD_DIR=.tmp/mobile LEVELS=4 node tools/profileMobile.mjs
BUILD_DIR=.tmp/mobile node tools/profileMobile.mjs --rooms
```

El control de píxeles sincroniza CPU y GPU. No usar sus tiempos como benchmark. El modo de salas falla si las poblaciones crecen y el de bosque si se detectan píxeles distintos.
