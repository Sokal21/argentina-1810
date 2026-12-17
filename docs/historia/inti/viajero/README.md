# El viajero

Aparece junto a la salida del bosque al completar cada par de salas. El poncho naranja con guardas, la vincha y la manta enrollada permiten reconocerlo desde la cámara alta.

La lámina de SpriteCook parte del retrato del menú. Para Tripo se usaron el frente y el perfil derecho de `giro.jpg`. La espalda omitía la mochila. Tarea `14db9dad-a766-4a99-9ecf-f8b597cb5046`, modelo v3.1 con textura estándar y límite de 8.000 caras. Blender normalizó la altura y la paleta con `tools/blender/prepare_model.py`, opciones `--colors 40 --texture 512`. El saludo se aplica en Three.js al grupo del personaje.

El modelo animado usa el rig Tripo v1.0, tarea `28fb35e5-5285-480b-8188-980c6d128256`. Se adaptaron Walking de Mixamo (1–32, `--gait --feet`, paso) y Breathing Idle (1–130, `--feet`, espera) con retarget_rot.py. prepare_rigged.py combina ambos con `--front +x --colors 32 --texture 512`. La llegada recorre dos ciclos y medio con la distancia medida en el pie izquierdo y frena antes de mezclar con la respiración. Reemplaza el saludo sobre el modelo estático.
