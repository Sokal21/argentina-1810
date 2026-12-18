# Actualizaciones de contenido de 1810

La beta consulta [el manifest estático](https://1810-updates-beta.tomas-lautaro-lopez.workers.dev/manifest.json) una vez al arrancar. Cloudflare sirve archivos estáticos desde un proyecto independiente del sitio web. No hay servidor de aplicación, funciones por solicitud ni base de datos remota. Un push a main no publica contenido móvil.

## Instalar una base

- Ejecutar `pnpm mobile:beta` y compilar Android o iOS. La primera instalación requiere una actualización nativa. En adelante la versión de contenido se ve al pie de Pausa.
- `pnpm mobile:sync` sin canal genera una compilación sin consultas. Para una compilación destinada al canal de producción, usar `VITE_UPDATE_CHANNEL=production pnpm mobile:sync` una vez provisionado ese canal.
- Cada cliente lleva la clave pública y el catálogo de la base. La clave privada de firma vive en `~/.config/1810/updates.pem` en la máquina de publicación. Mantener una copia de seguridad cifrada por separado. No subirla a Git ni a Cloudflare. Perderla requiere distribuir una nueva aplicación que confíe en otra clave.

## Publicar

1. Cambiar los recursos existentes en `assets/` incluidos en `mobile/catalog.json` o la nota de Pausa en `mobile/novedades.txt` (texto plano de hasta 512 bytes). Se admiten modelos GLB, la música, videos de introducción e imágenes de portada y selección incluidas en ese catálogo. Mantener los contratos de animaciones y dimensiones. Rutas nuevas, cambios de lógica, HTML, JS y plugins requieren otra compilación.
2. Ejecutar `pnpm mobile:publish --prepare` para inspeccionar la lista y el tamaño del paquete. El paquete es acumulativo respecto de la base. Se omiten los recursos idénticos a los iniciales y se reutilizan los objetos de igual SHA-256. Límite de 8 MiB por recurso y 24 MiB en conjunto.
3. Con Wrangler autenticado en la cuenta del juego, ejecutar `pnpm mobile:publish` para beta. Prueba local adicional con `node tools/checkUpdates.mjs` sobre una compilación beta. Las pruebas de navegador simulan respuestas sin publicar nada.
4. Volver a abrir la app desde cero. Verificar nota y fecha UTC en Pausa. Para revertir un cambio, restaurar el contenido deseado en las fuentes y publicar **una versión nueva**. Una versión con número anterior se ignora para evitar reenvíos de manifests viejos.
5. Solo para el lanzamiento explícito de producción existe `pnpm mobile:publish production`. Tiene otro destino y la firma incluye el canal. Confirmar el nombre libre y el dominio antes de la primera publicación.

## Recuperación y límites

La firma es ECDSA P-256 sobre el texto exacto del payload. El cliente valida firma, canal, catálogo, rutas, tamaños y hashes. El catálogo permanece fijo durante la vida de esta base. Regenerarlo requiere planificar la compatibilidad y publicar otra versión nativa.

Los objetos se guardan en IndexedDB. La versión activa solo cambia después de comprobar todo y proteger las partidas. Se conserva la anterior. Si falla la carga o queda un primer arranque sin confirmar, el cliente vuelve a la anterior o a los archivos incluidos. La confirmación llega con el primer render completo. Esto no detecta defectos visuales ni garantiza que todas las escenas funcionen. Una descarga incompleta puede reusar archivos ya verificados al siguiente arranque. Si se elimina el almacenamiento local también se pierden las copias locales y la caché.

## Publicación automática en GitHub

El workflow `.github/workflows/mobile-beta.yml` evalúa los pushes a `main` que afectan a recursos, configuración móvil o herramientas de publicación. Compara la lista de archivos con el manifest firmado que está sirviendo la CDN. Si es idéntica omite el despliegue. En caso de cambios ejecuta TypeScript y los tests antes de publicar. Después verifica el manifest, las cabeceras de acceso y cada objeto en la CDN. También admite una ejecución manual desde Actions en main para volver a emitir el contenido aunque coincida.

El entorno `mobile-beta` solo admite la rama `main`. Requiere estos valores en Settings → Environments → mobile-beta.

| Tipo | Nombre | Contenido |
| --- | --- | --- |
| Secret | `MOBILE_SIGNING_KEY` | Clave de firma PEM completa, con saltos de línea |
| Secret | `CLOUDFLARE_API_TOKEN` | Token de Cloudflare con Workers Scripts Edit, limitado a la cuenta del juego |
| Variable | `CLOUDFLARE_ACCOUNT_ID` | ID de la cuenta de Cloudflare |

La clave solo se pasa al paso de firma y el token al de despliegue. Los cambios que entren en main pueden modificar el workflow. Restringir el acceso de escritura y revisar los cambios en Actions y las herramientas de publicación. No incluir secretos en archivos del repo ni usar una sesión OAuth local como token de CI.

Para actualizar la nota, editar `mobile/novedades.txt` y hacer push a main. Los cambios en TypeScript, HTML, CSS o código nativo no se distribuyen por este mecanismo. Producción se mantiene separada y manual.
