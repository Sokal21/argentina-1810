# Cuarta ronda · Soldados en una sola malla y humo agrupado

Medido el 25/12/2026 sobre 5ca8dd9.

- **Cada soldado es una malla** ([oneSkin.ts](../../src/three/oneSkin.ts)). Un fusilero eran 10: el cuerpo y las piezas de sus armas, repetidas en la silueta roja y en la sombra. Las armas se unen a la piel y el nodo del que cuelgan pasa a ser un hueso más. Conservan su nombre, así que ocultarlas, moverlas o tirarlas funciona igual. Cada vértice lleva su clase de superficie (`piece`) en lugar del `FIGURE` del material.
- **Humo, polvo y sangre de los disparos** ([puffs.ts](../../src/three/puffs.ts)) van en dos mallas instanciadas, de atrás hacia adelante. Cada bocanada era una llamada.

## Medición

Chromium en Apple M4, 863 × 412, calidad alta, 12 realistas, CPU frenada 6 veces. La Mac tenía otras aplicaciones cargándola, así que las dos versiones se midieron intercaladas, cerca de un segundo cada una, 14 pares. Vale el cociente entre pares, no los milisegundos.

| | Inti | Inti, repetición | Cabral |
|---|---:|---:|---:|
| Llamadas por cuadro | 642 → 383 | 608 → 372 | 337 → 130 |
| World3D.draw, después / antes | 0,75 | 0,56 | 0,69 |
| Cuadro completo, después / antes | 0,79 | 0,59 | 0,81 |

La repetición de Inti fue la más ruidosa.

## Imagen

Con el juego detenido, ocho copias de cada tipo de soldado en poses y con armas distintas, sueltas contra unidas, en los mapas de Cabral e Inti: entre 0 y 14 píxeles distintos por prueba, a lo sumo uno con cambio visible (más de 24 sobre 255). Humo: 4 y 1. Sangre: 0. No se enlazó ningún programa en plena pelea.

Falta medir en un teléfono.

Al actualizar Three, revisar que `Skeleton.update` siga llenando `boneMatrices` y que `SkeletonUtils.clone` siga usando `skeleton.clone()`. Lo cubren los tests `oneSkin` y `puffs`.
