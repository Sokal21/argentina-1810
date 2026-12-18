# El Baqueano

Jefe intermedio del camino de Roca. Gaucho ficticio de 55 años, delgado y curtido, de barba gris, sombrero negro de ala ancha y poncho bordó gastado. Lleva boleadoras de tres piedras y facón. Lo acompañan dos perros negros grandes con collares de cuero.

## Encuentro

Al entrar Inti al claro se oye un silbido. Los perros salen del monte por lados opuestos y dan media vuelta alrededor de Inti. La frase dura tres segundos. Inti puede moverse durante la frase y atacar o esquivar desde que termina, un segundo antes del primer ataque enemigo. La pelea empieza sola. En desarrollo, `?jugar=inti&ir=baqueano&intro=1` repite la entrada sin daño hasta que el jugador toma el control y comienza el combate normal.

> Mirá vos… La hija de la Luna. Pensé que eras cuento de fogón.

Una sola fase. Mantiene distancia y lanza las boleadoras mientras los perros flanquean a Inti. Mientras uno entra a morder, el otro busca cortarle la salida a Inti desde el flanco opuesto. Un destello rojo sobre la cabeza del atacante anticipa la mordida. Cuando cae el último perro, el Baqueano saca el facón y busca acercarse para dar dos cortes. Un destello rojo anticipa cada corte. Un destello ámbar en la mano anuncia la suelta de las boleadoras durante los últimos 0,3 segundos del gesto. El suelo queda sin marcar. Entre lanzamientos pasan al menos 4,5 segundos. A solas puede lanzar el facón en línea recta tras un destello rojo de medio segundo. El tiro se esquiva de costado y se frena en los árboles. Mientras quede algún perro, el impacto ralentiza a Inti durante 1,2 segundos. Cuando queda solo, el Baqueano lanza más rápido, con mayor alcance y área de impacto. Si acierta, le ata los tobillos durante 1,35 segundos. Inti puede atacar pero no desplazarse ni esquivar. Avanza en la dirección de cada corte y queda expuesto tras el segundo.

Al caer suelta el facón si lo tenía en la mano, se sostiene el abdomen y queda de rodillas, cabizbajo, respirando con dificultad. Los perros que siguen en pie dejan de atacar y se echan a su lado.

> Andá nomás… Ojalá tengas más suerte que yo.

Son sus únicas dos intervenciones. Ocupa la cuarta de seis salas del camino de Roca. Suelta cuatro orbes y, al abrirse el bosque, el viajero ofrece un objeto a elección.

## Referencias

Los conceptos de SpriteCook usan como referencias el [diseño de Roca](../../../../assets/roca/concept/roca_d.png) y las [vistas de Inti](../../../../assets/machi/3d/giro_a.png). Se eligió el [concepto B](baqueano_b.png). Conserva el poncho sobre ambos hombros y la rastra de plata.

La [primera lámina](giro_1.jpg) sirve de base para el modelo. Vistas de [frente](vista_frente.png), [perfil izquierdo](vista_izquierda.png), [espalda](vista_espalda.png) y [tres cuartos](vista_tres_cuartos.png). El facón y las boleadoras se arman en Three.js. Los dos perros usan esqueletos independientes del [mismo modelo](../../../../tools/blender/animals.md).

La [segunda lámina](giro_2.jpg) queda como referencia de color. En el perfil una bota apunta en la dirección equivocada.

## Modelo base

Para reproducir el [modelo](../../../../assets/baqueano/3d/baqueano.glb) desde el original de Tripo, usar `prepare_model.py` con `--colors 24` y luego `decimate.py` con `--faces 2500 --weld 1`. La unión previa evita que se abran las costuras del poncho y el sombrero al reducir la malla.

## Rig y movimiento

El [visor](../../../../modelos.html?modelo=El%20Baqueano) usa [baqueano_animado.glb](../../../../assets/baqueano/3d/baqueano_animado.glb). Rig bípedo de Tripo v1.0, tarea `5712d97d-a0e1-4d55-aa21-50a5b765e264`, 41 huesos. El cuerpo optimizado tiene 2474 triángulos.

Para reproducirlo desde el rig, usar `tools/blender/retarget_rot.py` con las capturas de Mixamo de `tools/mocap`.

- `breathing_idle.fbx --name reposo_mixamo --feet`
- `walking.fbx --name caminata_mixamo --frames 1:32 --gait --feet`

- `Sword And Shield Slash.fbx --name facon --feet`
- `Magic Spell Pack/standing 1H cast spell 01.fbx --name tiro --feet`
- `Praying.fbx --name rodillas --ground`

Combinar el rig y las cinco animaciones con `prepare_rigged.py --front +x --colors 24`. Reducir con `decimate.py --faces 2500 --weld 1` y aplicar `tools/blender/baqueano.py -- entrada.glb arquero.glb atras.glb arrojar.glb salida.glb` para la caída de rodillas. [Fotogramas de control](movimiento.png).

## Lanzamiento

La captura de mano levantada queda para el silbido. Para generar `arquero.glb` usar el mismo rig con `retarget_rot.py` y `Goalkeeper Overhand Throw.fbx --name tiro --feet --keep-turn --twist .85`. El archivo fuente queda en Descargas. El visor y el combate usan los fotogramas 25 a 49 a 30 fps, con la suelta en 35,5. El apoyo y el vuelo se ajustan en `src/three/boleadoras.ts`.

Para el retroceso, generar `atras.glb` con el mismo rig y `Walking Backwards.fbx --name caminata_atras --frames 1:36 --gait --feet`. El desplazamiento real en el suelo determina la velocidad de los pasos.

Para el lanzamiento de facón, generar `arrojar.glb` con `retarget_rot.py` sobre el mismo rig y `Throw Object.fbx --name arrojar --frames 54:122 --feet --keep-turn --twist .85`. El recorte elimina la recogida del suelo. La mano suelta el arma en el fotograma 16 de 54 del clip exportado.
