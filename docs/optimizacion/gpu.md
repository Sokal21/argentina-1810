# Renderizado móvil de 1810

Auditoría estática sobre 373e6a2. No se midió hardware ni se atribuyen milisegundos a las hipótesis. El objetivo es sostener 30 FPS (33,3 ms por cuadro) o 60 FPS (16,7 ms) conservando el pixel art y la legibilidad. Los tiempos de CPU y GPU pueden solaparse.

## Qué se dibuja realmente

La entrada principal usa Phaser transparente sobre Three. Chrome iOS fuerza Canvas para Phaser, los demás usan AUTO (src/main.ts, líneas 44–57). No asumir que WKWebView se identifica como CriOS. La ruta de partida es GameScene.ts L1905 → world3d.ts L796 → view.ts L380–408, dentro de src/scenes y src/three. Medir esta ruta y contabilizar el HUD de Phaser aparte.

| Etapa | Evidencia | Costo a aislar |
|---|---|---|
| Reflejo | reflections.ts L40–62 | Si hay superficie próxima y fuerza positiva, vuelve a renderizar con cámara reflejada a las mismas dimensiones internas. Se inhibe la actualización global de sombras. |
| Sombras | view.ts L22–34, L117–137, L248–285 y lamps.ts L23–38, L98–102 | Sol con BasicShadowMap ajustado a cámara. Si hay fogón activo cerca del foco (<1800 unidades), la luz puntual solicita renovar las seis caras de 256² cada cuadro. |
| Geometría | pixels.ts L132–178 | Una pasada MRT escribe dos adjuntos RGBA de media precisión y profundidad. Evita una pasada geométrica separada para normales. |
| Contornos y contacto | pixels.ts L219–254, L288–351 | Cuadrilátero de pantalla, vecinos para aristas y hasta 12 muestras de profundidad para oclusión en píxeles elegibles. Hay ramas de material que usan el alfa por encima de 1. |
| Brillo | view.ts L140–149, L168–174 y Three instalado, examples/jsm/postprocessing/UnrealBloomPass.js L282–366 | Cuando está activo, 13 dibujos de cuadrilátero a tamaños distintos. Uno de extracción, diez de desenfoque en cinco escalas, composición y suma. |
| Salida | view.ts L146–149 y look.ts L305–329 | OutputPass y acabado artístico separado con muestreo RGB desplazado, etiquetas y efectos atmosféricos. |
| Superposición | view.ts L405–408 | Render adicional de la escena over sin borrar el color. |

Así, con bloom, hay 16 dibujos de pantalla del compositor contando contornos, salida y acabado, además de los dibujos de escena. Esto no equivale a 16 recorridos a resolución completa. La cantidad de llamadas y triángulos de escena depende del mapa y del encuadre. Ya hay instanciación en forest.ts L226 y world.ts L435–494. Comparar visibilidad por celda antes de fusionar geometría, ya que un lote gigante puede destruir el descarte espacial.

## Dos decisiones que cambian la prioridad

1. Cambiar de 560 a 440 en main.ts L26–38 afecta el tamaño virtual de Phaser. El mundo Three calcula su propia escala a partir de innerWidth, innerHeight y SHORT_SIDE=257 (view.ts L53, L117, L216–237). Para 390 × 844 CSS, pixel=3 y modo pixelado son unos 257 × 556 píxeles internos con DPR del renderer igual a 1. Los dos adjuntos de color de MRT suman unos 2,18 MiB antes de profundidad y otros destinos. Reducir otra vez la resolución puede afectar más a la lectura del enemigo que al tiempo de cuadro. Cualquier cambio debe preservar la proyección, el apuntado, los pasos enteros de cámara y el tamaño visible del mapa.
2. Los niveles de economía recortan primero la sombra de 2048² a 1024², después bloom y finalmente sombras. El último limita a 30 FPS. Reducir la sombra divide por cuatro sus texeles, pero conserva casi todo el envío de geometría. Reflejos y oclusión siguen dependiendo del look, sin ajuste explícito en esa escala (view.ts L155–183, L400–404). Los niveles mezclan variables. Un salto entre niveles no identifica el cuello de botella.

## Experimentos, en orden

**P0 · Contadores completos.** En una compilación de diagnóstico, guardar info.autoReset, desactivarlo, invocar renderer.info.reset() una vez al inicio de View.draw y registrar diferencias de info.render.calls y triangles tras reflejos, compositor y over, restaurando el ajuste al terminar. Dejar el reinicio automático puede mostrar sólo over. Para separar sombras del color, comparar con sombras desactivadas en una repetición idéntica o capturar el cuadro con depurador de GPU. Anotar dimensiones, cantidad de programas, materiales visibles, luces activas, nivel y mapa. No usar info.memory como bytes de VRAM.

**P0 · Verificar compatibilidad.** Probar creación, primer render, pausa y recuperación del contexto en WebView Android y WKWebView. Confirmar destinos MRT completos con formatos activos al iniciar, fuera del bucle. Si falla la escritura flotante, diseñar variante de materiales y salida. Forzar RGBA8 sin recodificar rompe etiquetas de normal y luminancia HDR. Registrar si Phaser y Three mantienen dos contextos WebGL y probar Phaser Canvas en un grupo separado.

**P1 · Sombras y luces.** Recorrer el bosque de Inti, ciudad con Cabral y fogón cercano. Cambiar una variable por ejecución. Comparar sol 2048, 1024 y apagado. Para fogón comparar seis caras por cuadro, cada tercer cuadro y sombra apagada conservando luz. Si dominan triángulos, probar mallas simplificadas para proyectar sombras de copas y límites por distancia. Si domina iluminación, comparar variantes de 4 y 2 luces de entorno (lamps.ts L23, L108–118) manteniendo fija la cantidad por perfil para evitar recompilar al moverse. Una intensidad cero no garantiza eliminar trabajo en el shader. Verificar parpadeo y sombra del protagonista al esquivar.

**P1 · Reflejos.** En el mismo tramo con barro o agua repetir con reflejo completo, mitad de ancho y alto, y sin reflejo. La mitad por eje recorta 75 % de píxeles del destino, sin recortar necesariamente llamadas ni vértices. Si sólo apagar ayuda, restringir objetos reflejados mediante capas. Validar continuidad en orillas y durante paneos.

**P2 · Postprocesado.** Mantener fija la escena y comparar bloom activo y apagado, luego AO 12, 4 y 0 muestras. Si hay margen para recuperar brillo, ensayar dos o tres escalas con pesos recalibrados. Probar al final la eliminación de una pasada de salida, preservando la conversión a espacio de pantalla antes del acabado. Revisar capturas de fuego, rayo, enemigos oscuros, interiores y efectos de daño con idéntica exposición. Medir tirón de primera activación de habilidades y variantes antes de introducir precalentamiento.

**P2 · Calidad adaptativa.** El control actual observa FPS medios sólo en táctil, tras espera inicial y persiste reducciones (main.ts L96–136). Durante cada comparación fijar calidad y omitir cambios automáticos. Después elegir escalones según el perfil observado, separar cargas transitorias de caídas sostenidas y aplicar histéresis al recuperar calidad. No exigir 45 FPS cuando el límite solicitado sea 30.

## Cómo decidir

Usar tres repeticiones por variante, con ruta, cámara y número de actores reproducibles. Separar primer ingreso de 60 s de combate tras calentamiento. Alternar orden A/B para reducir sesgo térmico. Reportar mediana, p95 y p99 de intervalos entre cuadros presentados, cuadros que pierden el plazo, llamadas y triángulos. Si está disponible, usar EXT_disjoint_timer_query_webgl2 con lectura diferida, sin consultas solapadas y descartando intervalos disjoint. Sin la extensión, identificar explícitamente la medición como tiempo de cuadro o de envío CPU. Evitar gl.finish y lecturas síncronas por cuadro. Repetir 20 min en los equipos objetivo antes de aceptar un perfil. Conservar cambios cuyo efecto supere la variación entre repeticiones y no produzca regresiones visuales ni de entrada.

Fuentes técnicas de contraste en [WebGLRenderer de Three.js](https://threejs.org/docs/pages/WebGLRenderer.html) y [prácticas de WebGL de MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices). Para el recuento de pases y sombras se consultó directamente la dependencia instalada, incluidos src/renderers/WebGLRenderer.js L1731–1737 y src/renderers/webgl/WebGLShadowMap.js L170, L287–297.
