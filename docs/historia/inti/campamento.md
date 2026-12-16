# El campamento del arrayán

## La loma · concepto elegido

![La loma](conceptos/loma.png)

La referencia para construir el campamento es **C · La loma**. El arrayán domina el fondo desde la roca, con las raíces iluminadas a la vista. El fogón queda en el centro del claro, entre el camino a la estepa y el sendero del bosque.

También se aprobaron los diseños del [cacique y la madre con su hija](conceptos/personajes.png) y las [tres variantes de ruka](conceptos/rukas.png). El claro y El arroyo quedan como estudios alternativos.

## Lo decidido

El campamento reemplaza la bifurcación inicial. Se mantiene el atardecer del juego durante todos los intentos. Hay seis rukas y dos encuentros, la madre con su hija y el cacique. El ataque dejó casas quemadas. Otras familias todavía cuidan a sus enfermos.

Inti aparece al pie de un arrayán mágico enorme. Al morir vuelve al mismo lugar y el campamento recupera su estado inicial. Nadie recuerda la partida anterior.

Hay que escuchar al cacique y a la madre en cualquier orden. Una vez escuchados los dos pedidos, el jugador elige caminando. A la izquierda espera el ejército de Roca y a la derecha el Wekufe. La elección dispara la apertura de cuatro segundos que ya tiene cada camino.

## Propuesta para recorrerlo

Desde las raíces tiene que verse el fogón entre las dos salidas. Colocar la copa detrás de la zona de paso para que no tape a los personajes. El cacique está junto a una ruka quemada, de cara al camino de tierra. La madre está arrodillada a la entrada de la ruka de los enfermos. El camino de la derecha se pierde entre pastos marchitos y araucarias. Se puede volver al árbol desde los dos lados sin rodear una casa.

El arrayán marca el regreso de Küyen. Un pulso de luz recorre las manchas claras del tronco, baja por las raíces y se apaga cuando Inti recupera el control. Es una invención narrativa del juego. El color canela, las ramas retorcidas y las placas claras se basan en el [arrayán del sur descrito por Parques Nacionales](https://www.argentina.gob.ar/node/278806).

Para las rukas se proponen variantes ovaladas de madera y paja, entre las formas que documenta el [Museo Chileno de Arte Precolombino](https://museo.precolombino.cl/aprende/pueblos-culturas/pueblos-originarios/mapuche/). Falta elegir la referencia regional definitiva para 1879.

## Habitantes y diálogos de prueba

- **El cacique** espera a la izquierda del fogón. «¡Mirá lo que hicieron, Inti! Quemaron nuestras casas. El ejército de Roca marcha al oeste. ¡Tenés que frenarlo ya!»
- **La madre** sostiene a su hija bajo una manta. «La plaga recorre el pueblo, Inti. Mi hija arde de fiebre… Seguí la senda de la derecha y ahuyentá a los espíritus malignos.»
- **La niña** duerme en brazos de su madre. Su respiración se oye al acercarse.

## El regreso de Küyen

Al caer Inti, la cámara se acerca y aparece la luna sobre el pueblo. En el camino del ejército arden las casas. En el de los espíritus, la niebla de la plaga cubre el suelo. Küyen se manifiesta solo como la luna y su luz.

«Mientras vuelva la luna, aún habrá tiempo.»

La luz baja desde la copa del arrayán hasta las raíces. Inti se incorpora y vuelve el atardecer habitual. La primera secuencia dura unos 13 segundos y las siguientes unos 9, aparte de la carga del juego. La frase de Küyen se mantiene 4,5 segundos a plena opacidad en cada regreso. La pestaña solo recuerda si ya mostró la secuencia larga. Cada intento comienza de cero.

## Conceptos de SpriteCook

| Estudio | Referencia visual |
|---|---|
| [A · El claro](conceptos/claro.png) | Distancia a los dos pedidos y lectura de las salidas. |
| [B · El arroyo](conceptos/arroyo.png) | Luz en la copa y reflejos junto a las raíces. El agua exige resolver el cruce. |
| [C · La loma](conceptos/loma.png) | Escala del arrayán, raíces sobre la roca y espacio libre en el centro. |
| [Cacique y madre con su hija](conceptos/personajes.png) | Siluetas, vestuario y postura. |
| [Rukas](conceptos/rukas.png) | Casa familiar, refugio de los enfermos y estructura quemada. |

## Primer paso en 3D · El arrayán

La [hoja A](arrayan/giro_a.jpg) conserva la rama larga a la izquierda y la entrada entre las raíces. Se usaron el frente, el perfil izquierdo y la espalda para generar [el modelo](../../../assets/arrayan/3d/arrayan.glb). Se puede revisar [desde ocho ángulos](conceptos/arrayan-vistas.png). La [hoja B](arrayan/giro_b.jpg) queda como alternativa.

El árbol mide 386 unidades de dibujo frente a las 81 de Inti, contando la roca. La malla tiene 5.200 triángulos. La textura de 1024 px usa 36 colores. Para reproducir el brillo después de preparar y simplificar el modelo, se usó `tools/blender/glow.py` con `--colors 107,182,161 --near 5 --to 26,242,255`.

En la escena inicial, la copa y la rama izquierda reciben las ráfagas del bosque. El mismo cálculo desplaza la sombra. La roca y los escalones se mantienen fijos. La luz de las raíces pulsa mientras Inti está en la base. Por ahora los escalones son decorativos.

## Segundo paso · Ruka familiar

Abrí `?jugar=inti&ruka=tripo` o `?jugar=inti&ruka=blender` y alterná con los botones. La vista amplía el claro y separa el arrayán para comparar las dos cubiertas con la misma luz. Inti queda quieta junto a la entrada. «Jugar» vuelve a la partida normal.

- [Tripo en el juego](ruka/comparacion-tripo.jpg) · [Ocho vistas](ruka/tripo.png). Generada con tres ángulos de la [primera referencia](ruka/giro_0.jpg).
- [Blender en el juego](ruka/comparacion-blender.jpg) · [Ocho vistas](ruka/blender.png). Modelada con [ruka.py](../../../tools/blender/ruka.py).

Ambos exteriores miden 220 unidades de dibujo. En [La loma](ruka/la-loma.jpg) se alternan los dos modelos en seis ubicaciones, con distintas alturas y orientaciones. Las salidas están después de las últimas rukas, a 1176 unidades del inicio en cada dirección.

## El fogón

El arrayán queda 256 unidades por detrás de Inti, en el vértice del claro. El fogón se encuentra 90 unidades a la izquierda y 71 hacia el fondo desde el inicio, para dejar libre el paso entre ambas salidas. El círculo de piedras tiene colisión. La leña, las llamas, las chispas y la luz cálida se ven desde el inicio.

## Los patios de La loma

Hacia [Roca](ruka/ataque.jpg), una ruka tiene el techo hundido y todavía humea. Hay cenizas, maderos quemados y pilas de leña junto a las otras dos viviendas. Hacia [el Wekufe](ruka/plaga.jpg), la manta y las vasijas señalan la entrada de la familia. En los pastos secos aparecen motas del mismo verde que identifica a los apestados. Es un indicio visual de la plaga, sin daño para Inti.

## Madre e hija · estudio de postura

[Las tres posturas](conceptos/madre-hijo.jpg) conservan las trenzas, el chal azul y la manta rojiza. De izquierda a derecha, la madre levanta la mirada, abriga a la niña contra el pecho o le toca la frente. Se eligió [B, el abrazo](madre/abrazo.png). La madre está arrodillada, con la mejilla apoyada en la niña. En las [vistas para modelado](madre/giro_b.jpg) prevalece el frente para los ojos cerrados y la inclinación de la cabeza. La lámina se generó en SpriteCook a partir de la referencia de personajes del campamento y el giro A de Inti.

La [madre y su hija](madre/encuentro.jpg) están sobre la manta de la primera ruka a la derecha. El modelo usa las tres vistas de B. Tras preparar el GLB con 32 colores a 512 px y simplificarlo a 3200 triángulos, `tools/blender/abrazo.py` fija la base del vestido y anima el torso con la niña en el clip Arrullo. La cámara se acerca al recorrer las rukas y encuadra a ambas al llegar a la manta. Mientras habla, [sigue a Inti con la mirada](madre/mirada.jpg) girando el cuello y los hombros. Al terminar vuelve a inclinar la cabeza sobre su hija. Al acercarse, [la madre habla](madre/dialogo.jpg) sin interrumpir el movimiento. «La plaga recorre el pueblo, Inti. Mi hija arde de fiebre… Seguí la senda de la derecha y ahuyentá a los espíritus malignos.»

## Cacique · estudio de postura

[Las tres posturas](conceptos/cacique.jpg) conservan el poncho bordó, la vincha tejida y el pelo entrecano. De izquierda a derecha, el cacique espera de pie, aprieta el poncho contra el pecho o abre las manos al hablar. Se eligió [B, el duelo](cacique/duelo.png). Las [vistas para el modelo](cacique/giro_b.jpg) conservan la mirada baja, la mano derecha sobre el pecho y el borde quemado del poncho.

El [encuentro con el cacique](cacique/encuentro.jpg) se activa al pasar frente a las ruinas, en el camino izquierdo. El cacique levanta la mirada y da un pisotón que levanta polvo una vez por encuentro. El zoom y la distancia desde el inicio son iguales a los de la madre. La respiración usa el clip Duelo de ocho segundos. El viento del bosque mueve la parte suelta del poncho. El diálogo usa la misma tipografía y aparición por proximidad que el de la madre.

[Modelo desde ocho ángulos](cacique/vistas.png). Preparado con 32 colores y textura de 512 px. Se simplificó a 3200 triángulos antes de animarlo con `tools/blender/duelo.py`.
