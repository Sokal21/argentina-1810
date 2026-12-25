# 1810 · Rendimiento

**[Navegador de escritorio · mediciones y comparación visual](escritorio.md)**

**[Cuarta ronda · soldados en una malla y humo agrupado](cuarta-ronda.md)**

**[Tercera ronda · CPU del dibujo](tercera-ronda.md)**

**[Segunda ronda y aplicaciones de prueba](segunda-ronda.md)**

**[Resultados de la primera implementación y pruebas visuales](primera-ronda.md)**

Diagnóstico inicial sobre 373e6a2 del juego de index.html, con Phaser 3.90 y Three r186. El objetivo propuesto es sostener la respuesta del combate, la lectura de los ataques y el estilo visual durante 20 minutos en teléfono. Esta investigación agrega herramientas de diagnóstico. No cambia la versión jugable.

## Primeras decisiones

1. Corregir y probar la cadencia del modo de ahorro antes de reducir más la calidad. El mismo escenario que alcanza 60 dibujos por segundo sin límite cae por debajo de 23 al pedir 30.
2. Verificar el descarte de actores por sala. Hay crecimiento reproducible en transiciones controladas. Medir también al matar normalmente a todos los enemigos.
3. Separar en el perfilador el fogón, el sol y los reflejos. La mayor diferencia de geometría está en las sombras de la escena inicial de Inti. Mantener en lo posible las sombras de contacto que ubican a los personajes.
4. Preparar un paquete móvil con archivos necesarios y un registro de sus dependencias. Esto reduce instalación y actualizaciones. La RAM y el uso de GPU se validan aparte.
5. Probar la versión web y después el mismo build local en Capacitor. Postergar una migración de motor hasta demostrar un límite del WebView en dispositivos representativos.

## Qué medimos

[Datos de la prueba](m4.jsonl) en Chromium 156, ANGLE Metal Apple M4, ventana táctil vertical de 390 × 844 CSS. Contexto nuevo por fila, acceso directo sin mover al héroe, 2 s de estabilización y 4 s de muestra. Una corrida exploratoria por condición, con otros procesos activos. El mundo midió **257 × 556** en los diez casos. Las cifras son medianas por dibujo salvo la última columna.

| Héroe | Nivel | Llamadas Three | Triángulos enviados | Intervalo p50 / p95 en ms |
|---|---|---:|---:|---:|
| Cabral | 0 · alta | 127 | 280688 | 16,6 / 17,8 |
| Cabral | 1 · mapa solar 1024 | 127 | 280688 | 16,7 / 17,3 |
| Cabral | 2 · además sin brillo | 114 | 280675 | 16,7 / 16,9 |
| Cabral | 3 · además sin sombras | 60 | 141603 | 16,7 / 17,5 |
| Cabral | 4 · además límite 30 | 60 | 141603 | 49,8 / 50,6 |
| Inti | 0 | 308 | 1205271 | 16,7 / 17,4 |
| Inti | 1 | 308 | 1205271 | 16,7 / 16,9 |
| Inti | 2 | 295 | 1205258 | 16,7 / 17,5 |
| Inti | 3 | 88 | 307399 | 16,7 / 17,4 |
| Inti | 4 | 88 | 307399 | 49,7 / 50,6 |

Al pasar de 2 a 3, la geometría enviada bajó 74,5 % en Inti y 49,6 % en Cabral. El salto de 0 a 1 reduce el mapa solar de 2048² a 1024², un cuarto de los texeles con la misma geometría en esta muestra. Quitar brillo ahorra 13 dibujos de pantalla. Su costo depende de las muestras de textura y píxeles procesados. Un contador de triángulos no predice el ahorro de batería o tiempo.

El script acumula [renderer.info](https://threejs.org/docs/pages/WebGLRenderer) entre todos los pases dentro de World3D.draw. Excluye Phaser, DOM y trabajo previo. intervalMs mide separación entre inicios de dibujo, drawMs duración CPU de esa función, ambos en pares p50/p95. Los contadores de texturas y geometrías no expresan bytes. readyMs es la marca desde navegación hasta iniciar cada ventana, sensible a cachés y compilación. No usarla como tiempo hasta poder jugar. Se excluyó otra ejecución con SwiftShader. Falta medir presentación, tiempo de GPU, energía y calor reales.

## Dos diagnósticos reproducibles

### El límite de 30

En unos cuatro segundos hubo 89 dibujos de Cabral y 91 de Inti frente a 240 sin límite en nivel 3. En Phaser, TimeStep.stepLimitFPS cuenta ticks antes de filtrar, acumula deltas suavizados y al cruzar 33,33 ms descarta el resto. [Simulación](cadencia.cjs) de 60 segundos con timestamps cada 1/60 s redondeados a 0,1 ms devuelve 20 callbacks/s y actualFps de 60. A 59,94 Hz devuelve 29,62. La sensibilidad a la cadencia está reproducida independientemente del costo del bosque. La simulación no representa todos los navegadores.

Probar un planificador con reloj monotónico y próximo plazo absoluto, que conserve el residuo, descarte deuda larga tras pausa y no ejecute varias simulaciones de golpe. Evitar dos limitadores activos. Comparar primero en una rama con la física y el delta intactos. Aceptar si a 60, 90 y 120 Hz simulados entrega 29–31 dibujos/s en promedio, sin deriva al correr 60 s, al guardar nivel 4 y al cambiarlo en vivo. Revisar distancias, estamina, duración de invulnerabilidad, disparos y respuesta al toque. En 50 o 144 Hz medir la alternancia inevitable de intervalos.

### Actores entre salas

[Prueba aislada](salas.json) de seis llamadas a enterRoom, con cuatro chonchones por sala y vaciado de la cola de altas de colisiones. Suben de 1 a 25 tanto los cuerpos como los colliders y de 27 a 147 los hijos de escena. Solo cuatro chonchones siguen en la lista. El experimento fuerza cambios sin esperar muertes ni pasos completos de física. No demuestra por sí solo una fuga persistente tras una partida normal.

Repetir con eliminación normal, esperar dos pasos y buscar referencias a zonas de salas anteriores. Si persisten, registrar y retirar los overlaps por sala, liberar zonas y objetos visuales propios y comprobar que los recursos compartidos sobreviven. Éxito cuando el conteo se estabilice a igual población y ningún proyectil interactúe con enemigos retirados.

## Experimento de sombras

[Resultados por variante](pases.jsonl) con nivel 2, mismo mundo en secuencia base → congelar actualización de la sombra puntual → omitir el método de reflejos → base. La sombra del fogón de Inti usó el mapa ya calculado durante 360 dibujos. La mediana pasó de 295 a 215 llamadas y de 1.205.258 a 984.038 triángulos. Al restaurarla vuelve al valor original. La reducción del 18,4 % en geometría afecta a esta vista. Ambas variantes mantuvieron unos 60 dibujos/s en la Mac. El contador skipped incluye el calentamiento e indica intentos omitidos, no pases de GPU que se hayan ejecutado.

Probar primero una sombra estática del entorno con sombra de contacto dinámica de los actores, o refrescar la sombra puntual al mover los objetos que la proyectan. Evaluar a 10 y 15 Hz con cámara móvil, viento y entradas al fogón. Mantener el parpadeo de intensidad. Validar capturas de pies, capa, árboles y sombras al salir del campamento. Queda una diferencia aproximada de 677 mil triángulos frente al nivel sin sombras. Aislar el sol midiendo emisores por sector, distancia y complejidad de sus mallas antes de modificar el bosque. Omitir reflejos no redujo apreciablemente los conteos iniciales de ninguno de los héroes. Repetir en agua y barro.

## Ejecución por etapas

| Orden | Experimento | Criterio para avanzar |
|---|---|---|
| 1 | Cadencia y ciclo de vida de actores. Añadir trazas de física, HUD y cuadros presentados. | Cumplir las dos pruebas anteriores, sin cambios en combate. |
| 2 | Variar solo la frecuencia de sombras, luego mallas simplificadas para proyectarlas, después brillo y oclusión. | Mantener capturas y legibilidad. Aceptar por menor tiempo o energía reproducible en móvil. |
| 3 | Separar fuentes de arte del contenido ejecutable. Medir GLB original frente a gzip, texturas grandes candidatas a KTX2 y precarga por héroe. | Arranque offline completo y sin faltantes. Medir primera acción, bytes de instalación, RAM máxima y bytes de actualización de una modificación pequeña. |
| 4 | Ajustar calidad automática por cuello de botella. En GPU probar menos pases y escala interna sin cambiar encuadre. En CPU revisar actores y asignaciones. | Mantener un escalón estable, recuperar calidad con margen sostenido y respetar la elección manual. |
| 5 | Comparar navegador y WebView con idénticos archivos en Android e iOS. | Sostener el perfil elegido durante 20 minutos y reanudar sin perder progreso, controles, audio ni contexto gráfico. |

En el paquete actual hay 339,86 MiB para auditar por nombre, con dependencias de juego confirmadas. No eliminarlos por patrón. Usar un manifiesto por ruta y hash, validar referencias dinámicas y probar instalación limpia, actualización interrumpida y vuelta atrás. Un cambio de balance no debería invalidar archivos gráficos sin cambios.

La posible retención de World3D queda detrás del trabajo de salas. Los caminos revisados en src/story/kuyen.ts, src/story/intiEnding.ts y src/main.ts usan navegación o recarga, que reemplaza el documento. Medir la caché estática si incorporamos reinicios internos sin recarga. Ver [liberación de recursos en Three](https://threejs.org/manual/pages/cleanup.html) y [compatibilidad de KTX2](https://threejs.org/docs/pages/KTX2Loader.html).

## Validación en teléfonos

- Elegir un Android de entrada, uno medio con GPU distinta y el iPhone más antiguo que queramos soportar. Anotar modelo, sistema, WebView, Hz, batería, brillo fijo, estado térmico inicial y si está cargando. Alternar orden A/B y enfriar entre pruebas.
- En cada equipo hacer tres repeticiones con semilla y entradas iguales. Separar apertura en frío, regreso con caché, campamento, recorrido del bosque, combate con orbes y nahuel, jefe, Cabral con tropa y granadas, agua y transición de sala. Capturar una interrupción y vuelta desde segundo plano. Repetir el peor recorrido 20 minutos.
- Objetivos iniciales por validar, 30 FPS sostenidos en gama de entrada y 60 donde haya margen. Medir intervalos presentados p50/p95/p99 y proporción por encima de 1,5 veces el presupuesto de 33,3 o 16,7 ms. Proponer menos del 5 % fuera de ese plazo durante combate y registrar cada pausa mayor de 100 ms. Comparar minutos 2–5 con 17–20, apuntar a menos de 10 % de deterioro del p95 y memoria estable con igual población. Registrar demora toque → primera reacción y rechazar regresiones.
- [Chrome DevTools en WebView](https://developer.chrome.com/docs/devtools/remote-debugging/webviews/) y [Web Inspector](https://webkit.org/web-inspector/timelines-tab/) para JavaScript y cuadros. Complementar con [perfilado térmico Android](https://developer.android.com/games/optimize/adpf/best-practices-adpf) e [Instruments](https://developer.apple.com/documentation/xcode/analyzing-the-performance-of-your-metal-app/) para proceso y sistema. Confirmar sin depurador conectado.

## Reproducción desde la raíz

```sh
pnpm build
node tools/profileMobile.mjs
node tools/profileMobile.mjs --passes
node tools/profileMobile.mjs --rooms
node docs/optimizacion/cadencia.cjs
python3 docs/optimizacion/inventario.py
```

Se requiere Chromium de Playwright. El perfilador abre Vite en localhost y usa contextos temporales. Controlar el campo gpu y descartar filas con niveles mezclados en levels. El acceso al juego usa CanvasPool de Phaser 3.90 y puede requerir actualización con otra versión. Para este estudio se compiló con Vite en un directorio temporal indicado mediante BUILD_DIR al perfilador. El inventario se hizo sobre dist local.

Anexos con referencias al código y experimentos específicos de [GPU](gpu.md), [CPU y física](cpu.md) y [recursos](recursos.md).
