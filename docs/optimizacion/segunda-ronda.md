# Segunda ronda y aplicaciones de prueba

Compilaciones locales de 1810 Argentina con Capacitor 8.7.1. El identificador provisional es `com.turbiocity.argentina1810`. Sin publicación, credenciales de tiendas ni cambios en el volumen del sistema. [Captura del simulador iOS](inti-ios.png) y [captura del emulador Android](inti-android.png).

## Qué se midió

| Prueba | Antes | Después |
|---|---:|---:|
| Siete vistas de Inti en calidad alta, triángulos enviados | 7.516.252 | 7.153.060 |
| Llamadas de dibujo acumuladas en esas vistas | 2.005 | 1.961 |
| Copias del grupo de enemigos en el ensayo de dos proyectiles | 50 | 2 |
| Niveles adicionales de siete texturas de muestra, estimación RGBA8 | 2,33 MiB | 0 |

- [Bosque](bosque-2.jsonl). Las dos columnas de cada par del archivo comparan Three sin descarte adicional y la implementación actual. Para la columna anterior de la tabla se tomó la versión ya optimizada de [la primera ronda](primera-ronda.json). Si la caja del lote toca el campo visual o la proyección de sombras, se comprueban las cajas individuales antes de enviar el lote. Si un árbol puede ser visible, se conserva el lote completo. Las instancias modificadas usan el descarte original. Se conservan movimiento, calidad y frecuencia de las sombras. Una bajada de 4,83 % en geometría no determina el costo neto de CPU o GPU.
- [Combate](../../tests/combatTargets.test.ts). El barrido reutiliza candidatos hasta impactar y vuelve a consultar el grupo después de un impacto. Mismo orden y mismos objetivos en la prueba sintética. Se evitan las listas de presas sin nahuel y las pasadas de actualización sin proyectiles.
- [Texturas](texturas-2.jsonl). Los materiales que muestrean el nivel base con NearestFilter no generan la pirámide de mipmaps. El HUD suavizado conserva sus niveles. El cálculo de memoria supone que todos los modelos de muestra están residentes y no incluye la sobrecarga del controlador. No medimos VRAM física.
- En Chromium, siete encuadres por héroe en los perfiles 0 y 4. Dos series independientes de 28 pares de imágenes con cero píxeles distintos en el búfer 3D. En la prueba de texturas solo se alternan las del héroe. La prueba de geometría cubre el bosque de Inti y usa a Cabral como control. No se alteró la cadencia de las animaciones de los personajes distantes para evitar cambios en la fase de sus acciones y sombras.

## Probar otra versión

Desde la raíz, con las dependencias del proyecto y Chromium de Playwright instalados.

```sh
pnpm test
pnpm mobile:sync
BUILD_DIR=.tmp/mobile LEVELS=0,4 node tools/profileMobile.mjs --forest
BUILD_DIR=.tmp/mobile LEVELS=0,4 node tools/profileMobile.mjs --textures
```

La sincronización recompila el juego y copia los archivos locales en ambos proyectos. Repetirla después de cambiar juego o recursos. El perfilador usa Chromium silenciado. Para Android en esta Mac se usaron el SDK 36 y el JDK 21 de Homebrew.

```sh
JAVA_HOME=/opt/homebrew/opt/openjdk@21 ANDROID_HOME="$HOME/Library/Android/sdk" android/gradlew -p android :app:assembleDebug
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -destination 'generic/platform=iOS Simulator' -derivedDataPath "$PWD/.tmp/ios-build" CODE_SIGNING_ALLOWED=NO build
```

El APK de depuración local ocupa 82,53 MiB. Los 606 archivos de .tmp/mobile coinciden byte a byte con los de ambos binarios. Las rutas de salida son `android/app/build/outputs/apk/debug/app-debug.apk` y `.tmp/ios-build/Build/Products/Debug-iphonesimulator/App.app`.

## Alcance de las verificaciones

Pasaron 523 pruebas. Se verificó el menú y la escena inicial de Inti en iPhone 17 Pro simulado y en un emulador Android API 36. Se activó el área segura de iOS porque la barra del sistema se superponía al menú. Para la prueba de juego se usó el acceso directo jugar=inti con la preferencia de música silenciada. En iOS se inyectó esa preferencia y el acceso directo solo en una copia temporal y después se reinstaló la compilación normal. En Android se hizo desde el WebView de depuración. En el emulador Android por software varios servicios del sistema dejaron de responder temporalmente. Se verificó la carga al 100 % y se capturó el juego a la resolución restaurada.

Antes de distribuir quedan la prueba sostenida en teléfonos físicos, firma de distribución, iconos y arranque definitivos y la revisión de todos los recorridos. Estos proyectos cargan el paquete local. Todavía no descargan actualizaciones remotas.
