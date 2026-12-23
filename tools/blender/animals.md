# Cuadrúpedos de Inti

- [Labrador de Feral Motion](https://feralmotion.itch.io/labrador). Conservar la licencia del autor. Usar la adaptación dentro del juego y no redistribuir el paquete por separado. Se redujo la malla, se ensanchó el pecho y se agregaron pelaje oscuro y collar con remaches.
- [Jaguar de Grab3D](https://grab3d.com/models/animals/jaguar/), CC0. Se redujo la malla y se adaptó la paleta. Attack conserva el salto original completo (pounce).

Extraer los GLB originales fuera del repositorio. Desde la raíz ejecutar

```sh
blender -b --python-exit-code 1 --python tools/blender/prepare_animals.py -- dog /tmp/labrador.glb assets/baqueano/3d/perro.glb
blender -b --python-exit-code 1 --python tools/blender/prepare_animals.py -- jaguar /tmp/jaguar-rigged.glb assets/nahuel/3d/jaguar.glb
```

## Caballo del Infernal

[Western Horse de vinish.dev](https://vinish.dev/free-3d-models/horses), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). La adaptación reduce la malla, ajusta la escala y el grosor de las riendas y reúne los materiales en una paleta. Conservar la atribución en los créditos al incorporar el caballo al juego.

Descargar el [GLB original](https://vinish-models.pages.dev/horses/western-horse.glb) fuera del repositorio y ejecutar desde la raíz

```sh
blender -b --python-exit-code 1 --python tools/blender/prepare_horse.py -- /tmp/western-horse.glb assets/infernal/3d/caballo.glb
```

En `modelos.html?modelo=Caballo%20del%20Infernal&clip=Gallop` el ciclo se reproduce en el lugar. El desplazamiento del jinete y del caballo queda a cargo del juego.

### Infernal montado

Con `caballo.glb` e `infernal.glb` en `assets/infernal/3d/`, ejecutar desde la raíz

```sh
blender -b --python-exit-code 1 --python tools/blender/mount_infernal.py
```

El script genera `montado.glb` y conserva los dos originales. Incorpora los huesos del jinete, el poncho, las riendas y la lanza al esqueleto del caballo. Para cada cuadro toma la posición del asiento y los estribos de la malla animada. El panel inferior del poncho original estaba unido a las piernas y se reemplaza por tela articulada. Los puntos de anclaje y los pesos están ajustados a estos modelos.

En el modelo montado, `Gallop` dura 0,88 s y contiene dos trancos de 0,44 s. El poncho completa una ráfaga en esos dos trancos. Para sincronizar el avance o el sonido de los cascos, usar la duración de un tranco.

Probar `Idle`, `Walk`, `Trot` y `Gallop` en `modelos.html?modelo=Infernal%20montado&clip=Gallop`. Reproducir siempre un clip al mostrar el conjunto, ya que en la pose de referencia el jinete está de pie.
