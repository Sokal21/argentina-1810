# Cuadrúpedos de Inti

- [Labrador de Feral Motion](https://feralmotion.itch.io/labrador). Conservar la licencia del autor. Usar la adaptación dentro del juego y no redistribuir el paquete por separado. Se redujo la malla, se ensanchó el pecho y se agregaron pelaje oscuro y collar con remaches.
- [Jaguar de Grab3D](https://grab3d.com/models/animals/jaguar/), CC0. Se redujo la malla y se adaptó la paleta. Attack conserva el salto original completo (pounce).

Extraer los GLB originales fuera del repositorio. Desde la raíz ejecutar

```sh
blender -b --python-exit-code 1 --python tools/blender/prepare_animals.py -- dog /tmp/labrador.glb assets/baqueano/3d/perro.glb
blender -b --python-exit-code 1 --python tools/blender/prepare_animals.py -- jaguar /tmp/jaguar-rigged.glb assets/nahuel/3d/jaguar.glb
```
