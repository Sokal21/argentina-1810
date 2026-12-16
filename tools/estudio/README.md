# Estudio de planos

En la raíz del proyecto, con las dependencias del juego instaladas y FFmpeg en el PATH, ejecutar
`node tools/estudio/servidor.mjs` y abrir http://127.0.0.1:5181/estudio.html.
El servidor del estudio es independiente de la partida y de la compilación pública.

- Arrastrar para orbitar, botón derecho para desplazar, rueda para acercar. Para un travelling, activar **Animar cámara**, seleccionar **Inicio** y **Final** y ajustar cada encuadre. Los cambios se guardan al mover la cámara. Al editar desde el medio de la toma se selecciona el extremo más cercano.
- **Seguir al personaje** mantiene las cámaras relativas al actor. Desactivarlo para trabajar con posiciones del mundo.
- **+ Encuentro con la madre** prepara una caminata y abre la cámara para incluir a la madre. En **Set** se puede cambiar por el cacique. El acompañante se coloca a 1,2 m del final de la trayectoria.
- Espacio reproduce y pausa. Las flechas avanzan o retroceden un cuadro. Las guías de tercios solo aparecen en el monitor.
- La caminata Mixamo usa los pies del modelo para calcular el avance. El resto de los clips se reproducen en su lugar. Los modelos pueden atravesar objetos del set.
- **+ Copia** duplica el plano activo. Los planos se conservan en el navegador, por origen. Para compartir o respaldar cada toma usar **Guardar JSON** y **Abrir**.
- **Exportar MP4** genera entre 1 y 15 segundos sin audio a 24 fps. Los cuadros se codifican con FFmpeg en esta computadora. **Fotograma** descarga un PNG. No se envían archivos a servicios de IA.
