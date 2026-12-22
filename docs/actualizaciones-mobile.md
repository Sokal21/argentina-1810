# Beta de 1810 para Android e iOS

Instalar el APK de la beta o la versión de TestFlight 1.1.0 (2) con Capgo. Al iniciar en frío, ambas plataformas consultan el [manifest firmado](https://1810-game-beta.tomas-lautaro-lopez.workers.dev/manifest.json). La beta anterior queda congelada en 1810-updates-beta. Se conserva el identificador interno android-beta para las instalaciones existentes. iOS exige además que iosNative en el manifest firmado coincida con la versión nativa instalada. La build 1.0 (1) necesita actualizarse por TestFlight. Producción sigue separada.

## Publicar

En main, los cambios de juego, recursos y herramientas definidos en mobile-beta.yml disparan GitHub Actions. También se puede ejecutar manualmente desde Actions sobre main. Actualizar `mobile/novedades.txt` para la sección Novedades en Pausa (hasta 512 caracteres).

El workflow prueba y compila la versión móvil, firma el inventario completo con P-256, lo valida con el verificador del cliente y publica los archivos estáticos en Cloudflare. Luego compara el manifest y todos los SHA-256 contra la CDN. Si falla esta última comprobación, revisar el despliegue ya publicado. Para revertir, restaurar el código y los recursos buenos en un commit nuevo y publicar de nuevo para obtener una versión creciente.

Capgo en modo manual reutiliza archivos locales, descarga los objetos que necesita y cambia de directorio como unidad. Se protegen las partidas antes del cambio. El cliente confirma el arranque tras el primer render y recuerda la versión intentada para evitar bucles. Sin conexión se usa la instalación local.

Los cambios de plugins, permisos o código nativo requieren otra instalación. Antes de integrar cambios incompatibles, actualizar versionCode y versionName en android/app/build.gradle, CURRENT_PROJECT_VERSION y MARKETING_VERSION en Xcode y native en mobile/game.json en el mismo commit. Los clientes de otra versión nativa conservan su instalación.

## Entorno mobile-beta

Restringirlo a main. Configurar los secretos MOBILE_SIGNING_KEY (PEM completo), VITE_SENTRY_DSN y CLOUDFLARE_API_TOKEN (Workers Scripts Edit en la cuenta del juego), y la variable CLOUDFLARE_ACCOUNT_ID. Mantener la clave privada respaldada fuera del repositorio. Revisar los cambios en main, especialmente los workflows y scripts con acceso a secretos.
