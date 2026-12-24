# Tercera ronda · CPU del dibujo

En combate el cuadro se va en preparar y enviar los dibujos. Cuatro cambios, medidos el 24/12/2026 sobre d7ecf79.

- **Un material de sombra por clase de malla** ([shadowMaterials.ts](../../src/three/shadowMaterials.ts)). Three comparte uno solo entre mallas con esqueleto, instanciadas y simples, y al alternarlas vuelve a buscar el programa en casi cada dibujo.
- **Lo oculto no se recorre** ([hiddenMatrices.ts](../../src/three/hiddenMatrices.ts)). Se calculaba la posición de miles de nodos de soldados lejanos. Quien pregunta por algo oculto sigue recibiendo su posición al día.
- **Sombra del fogón a unas 20 veces por segundo**, y solo si algo que ilumina puede verse ([lamps.ts](../../src/three/lamps.ts)).
- **Luces apagadas salteadas también en la web**, y en humo y polvo (`pixels.ts`). Antes era solo para la app. No se midió su efecto en GPU.

## Medición

Chromium en Apple M4, 863 × 412, calidad alta, 12 realistas, CPU frenada 6 veces. Compilaciones de antes y después en orden ABBA. Medianas en ms, una por vuelta.

| | Antes | Después |
|---|---:|---:|
| Inti, World3D.draw | 18,1 / 20,4 | 12,1 / 12,9 |
| Inti, cuadro | 23 / 26,4 | 16,9 / 17,2 |
| Inti, llamadas | 663 / 665 | 550 / 552 |
| Inti, búsquedas de programa por cuadro | 83 | 4 |
| Cabral, World3D.draw | 13,3 / 14,3 | 10 / 9,9 |
| Cabral, cuadro | 19,6 / 20,7 | 15,6 / 15,6 |
| Cabral, búsquedas de programa por cuadro | 36 | 4 |

En pelea, ocho cámaras por héroe con todo apagado y todo encendido dieron cero píxeles distintos. Esa prueba usa cuadros detenidos, así que no juzga la cadencia de la sombra del fogón con gente en movimiento. No hubo programas enlazados durante la pelea ni en `tools/profileSpells.mjs`.

Falta medir en un teléfono. La CPU frenada no equivale a un Galaxy A15.

Al actualizar Three, revisar que `Object3D` siga asignando `customDepthMaterial` en su constructor y que `WebGLShadowMap` lo lea. Los tests `shadowMaterials`, `hiddenMatrices` y `hearth` cubren el resto.
