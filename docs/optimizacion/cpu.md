# CPU y fluidez de 1810 en celulares

Auditoría estática de la entrada principal de Vite, Phaser 3.90 y su vista Three.js. No se midieron tiempos en teléfonos en esta auditoría. Las prioridades reflejan riesgo y facilidad de comprobación. Los números de línea corresponden al árbol inspeccionado sobre a4bfd84.

## P0 · Medir cuadros de juego

En `src/main.ts:26–31,102–136` hay cinco niveles, el último limitado a 30. En la dependencia instalada, `node_modules/phaser/src/core/TimeStep.js:660–699`, el contador de FPS sube **antes** de decidir si ejecutar el callback. Con el límite activo, un valor de 60 en `loop.actualFps` puede coexistir con 30 actualizaciones. El ajuste automático deja de bajar en ese nivel. El problema afecta especialmente a cómo evaluamos la mejora.

- En una compilación de producción instrumentada, contar por separado callbacks de pantalla, POST_RENDER de Phaser y llamadas de dibujo de la vista 3D. Esos contadores miden envíos. Contrastar con la pista de cuadros del dispositivo para conocer las presentaciones reales. Evitar el panel de desarrollo que escribe estado en cada POST_STEP (`src/main.ts:261`).
- Registrar intervalos con reloj monotónico, p50/p95/p99, pausas mayores de 50 y 100 ms y proporción de intervalos superiores a 1,5 veces el presupuesto elegido (16,67 ms a 60 o 33,33 ms a 30). Evitar el delta del juego para este cálculo. En `GameScene.ts:1327` se recorta a 50 ms.
- Separar en la traza física Arcade, actualización de GameScene, preparación y envío a Three, HUD y render de Phaser. Medir desde antes del paso de física, porque cronometrar sólo GameScene.update lo omite. El tiempo de CPU de una llamada WebGL tampoco equivale al tiempo de ejecución en GPU.
- Acumular en buffers acotados y exportar al terminar. Repetir tres veces por variante, misma ruta, semilla, entradas y calidad fija, tras precalentamiento. Alternar orden A/B, registrar temperatura si está disponible y probar al final con calidad adaptativa habilitada. Comparar perfiles con y sin captura de asignaciones para detectar interferencias.

## P0 · Comprobar si la física acumula trabajo entre salas

`src/scenes/GameScene.ts:2624–2668` vacía las listas de soldados y chonchones sin reiniciar la escena. Cada alta en la siguiente sala crea otro overlap entre el grupo de proyectiles y una zona. No se guarda ahí la referencia del collider. Incluso donde se destruyen zonas de la cacería (2484–2499), conviene verificar el registro de Arcade. `node_modules/phaser/src/physics/arcade/World.js:986–1055` recorre los colliders activos en cada paso, incluidos pasos adicionales de recuperación. Dormir a un actor gráficamente no garantiza que su callback salga de esa cola.

**Prueba.** Recorrer todas las salas de Inti y volver al título tres veces. Después de cada cambio esperar dos pasos de física y tomar estos contadores en una sonda temporal con acceso a la escena.

```js
const world = scene.physics.world;
const active = world.colliders.getActive();
const sample = {
  bodies: world.bodies.size,
  colliders: active.length,
  enabled: active.filter(c => c.active).length,
  children: scene.children.length
};
```

Registrar también cuántos enemigos se dieron de alta y de baja. Distinguir recursos persistentes, objetos de la sala actual y referencias a salas anteriores con una captura de heap. Un aumento proporcional a la población actual es esperable. El indicador decisivo es que queden referencias a enemigos retirados tras procesar las bajas. Repetir con oleadas de Cabral (`GameScene.ts:1757`).

**Si se confirma**, hacer que cada sala registre y libere sus colliders, zonas y objetos visuales al salir. Comparar después con un grupo persistente de zonas y un solo overlap, comprobando el orden de impactos simultáneos. Verificar que no desaparezcan actores que deben reaparecer y que cada proyectil aplique daño exactamente una vez. Evitar cambiar la frecuencia global de física antes de validar colisiones y desplazamientos a 30 y 60.

## P1 · Reducir asignaciones por cuadro y búsquedas repetidas

| Punto de inspección | Experimento aislado | Prueba de equivalencia |
|---|---|---|
| `GameScene.ts:3815–3826,1654–1658` | El getter foes copia tres listas en cada consulta, incluso dentro de cada muestra del barrido del mosquete. Preparar candidatos una vez por barrido, reevaluar exposición durante cada impacto. | Dos balas en un cuadro, bajas, aparición de refuerzos, jefe de cacería y rival. Mantener orden de selección. |
| `GameScene.ts:3281`, `src/nahuel/brain.ts:79–83` | Se proyectan todos los objetivos aunque el cerebro retorne inmediatamente en modo gone. Pasar lista vacía compartida en ese estado y mantener el resto de la actualización. | Invocación y desvanecimiento, primer y último golpe, limpieza visual. |
| `GameScene.ts:1803–1837` | Construye listas temporales para viento, tropas, orbes y HUD. Medir bytes por segundo y pausas de GC. Reutilizar sólo buffers cuyos consumidores no guarden referencias. | Sala con orbes y viento, comparación visual y de cantidad de luces al recogerlos. |
| `GameScene.ts:1534–1564,1664–1677` | Ya hay descarte por distancia para puestos. Contar tropas procesadas, dormidas y NPC consultados. Si pesa, actualizar visibilidad de objetos por cambios de misión y mantener cercanía interactiva por cuadro. | Regresar a un puesto, escoltar, recoger y volver a entrar en la zona. |

No guardar una única copia de foes durante toda la partida. La lista depende de la vida del jefe, disponibilidad de figuras, altas y modo versus. Empezar con ventanas cortas sin mutaciones. Rechazar cambios que sólo reduzcan líneas de código sin mejorar asignaciones o tiempos de cola.

## P1 · Pausas, batería y reanudación

El menú pausa la escena game (`src/main.ts:229–242`). HudScene tiene actualización propia (`src/scenes/HudScene.ts:258–280`). Phaser atiende el evento de ocultación en `src/core/Game.js:590` de la dependencia, pero `TimeStep.pause()` sólo guarda un timestamp (línea 468). Hay que observar qué deja de ejecutar cada WebView. El guardado de la rama que registra visibilitychange y pagehide en `GameScene.ts:1160–1166` quita los listeners al cerrar. También se guarda periódicamente en 1775.

1. Capturar 30 segundos jugando, 30 con menú abierto, 30 en segundo plano y volver. Repetir al bloquear pantalla, durante carga, con el joystick pulsado y con una tienda abierta.
2. Contar simulaciones, dibujos, temporizadores, eventos de audio y guardados por fase. Buscar picos periódicos alineados con serialización o escritura. Medir los intervalos de reanudación aparte.
3. Para juego individual exigir simulación detenida al ocultarse, cero dibujos de mundo mientras está pausado, audio suspendido y regreso sin ataque retenido, teletransporte ni doble reanudación. Conservar el motivo de pausa previo. Probar versus por separado para no interrumpir la conexión ni desincronizar al rival.
4. Si el menú sigue consumiendo CPU significativa, congelar el último cuadro y reducir actualizaciones del HUD conservando navegación por mando, teclado y tacto. Validar retorno tras pérdida de contexto. Si los guardados producen picos, omitir escrituras idénticas conservando el guardado final.

## P2 · DOM y controles

`src/touch.ts:251–287` ya evita algunos cambios redundantes, pero vuelve a escribir cooldowns y atributos de visibilidad en POST_STEP. `src/three/view.ts:360–362` consulta geometría DOM al convertir coordenadas desde `world3d.ts:753`. La lectura por sí sola no prueba que exista recálculo forzado. Buscar secuencias de escritura, recálculo de estilo y layout en la traza con dos pulgares activos. Sólo si aparecen, agrupar lecturas antes de escrituras, omitir valores invariantes y actualizar la caja del canvas al cambiar orientación, zoom, viewport o posición. Probar con áreas seguras, apuntado en bordes y menús. Mantener la frecuencia de lectura de entradas aunque baje la cadencia de indicadores visuales.

## Criterio de decisión

Primero corregir retenciones demostradas. Después elegir el bloque que más contribuya al p95 y p99 en el teléfono objetivo. Conservar una intervención si supera la variación entre corridas y mantiene daño, orden de impactos, duración de habilidades, progreso y respuesta táctil. Si el hilo principal queda libre mientras los cuadros siguen llegando tarde, trasladar la siguiente prueba al renderizado y composición.

## Segunda ronda · Cambios y comprobación

En el barrido de mosquete se comparte una lista sólo hasta el primer impacto, y se vuelve a consultar después. La prueba reproducible `pnpm exec vitest run tests/combatTargets.test.ts tests/nahuel.test.ts` compara dos barridos sintéticos de 25 muestras cada uno, con 24 candidatos iniciales, uno fuera de exposición y tres bajas por impacto. La implementación previa copia el listado 50 veces y la nueva 2, con los mismos impactos en orden (1 y 4). Es un contador de copias en este escenario, no una estimación de tiempo ni FPS. La búsqueda sigue comprobando las cajas en cada muestra.

Además, se evita construir objetivos del nahuel ausente y se omiten ambos filtros de limpieza en grupos de proyectiles vacíos. Sigue pendiente medir el efecto temporal conjunto en una partida real.
