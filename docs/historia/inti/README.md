# La peste del Wekufe

**El segundo arco de historia. Protagonista: Inti, la machi.**

Este documento junta todo lo que se decidió sobre el arco de Inti. Está a medio pensar: lo que dice
**decidido** lo dijo el usuario; lo que dice **propuesta** es para discutir. Se va llenando a medida
que se cierra. Las tareas están en beads, bajo la épica `arg-sur`.

A diferencia del arco de Cabral (*El vado de las Vizcachas*, una historia de misiones en un mapa),
este arco es **un desafío**: se juega como un *roguelike* al estilo de Hades. Cabral fue una prueba
técnica divertida; Inti es un arco más complejo y más mecánico, hecho con todo lo que aprendimos antes.

La base elegida para el campamento es [La loma](campamento.md).

## Recorrido jugable

En `?jugar=inti`, caminá a la izquierda (A) para ir a Roca o a la derecha (D) para ir al Wekufe.
Antes de la primera sala se reproduce una cinemática de cuatro segundos. A la izquierda se ve
*La columna* y a la derecha, *La última esperanza*. Podés saltearla con Enter, clic o un toque.
El destino queda fijo. Se sortean entre tres y seis salas, con más soldados en el camino a Roca y
más chonchones en el del Wekufe. Los dos caminos pueden tener apestados desde la segunda sala.
Al eliminar al último enemigo, caen los árboles del norte. Podés recoger los orbes y cruzar
entre los troncos para pasar a la siguiente sala con la vida y el maná que te quedan. Al morir se recarga la partida en la bifurcación.

Por ahora la bifurcación ocupa el lugar del pueblo y se llega al jefe final sin jefes intermedios
ni mejoras de Ayelén. Para probar los finales directamente, agregá `&jefe=roca` o `&jefe=wekufe`.

## La situación (decidido)

La campaña del ejército de Roca (1879) llega al sur. Con la columna viene **la peste**: las
enfermedades que traen los soldados diezman a la gente. Historia argentina en sentido amplio: el
juego no se ata a 1810.

**El pacto.** **Julio Argentino Roca**, el general que manda la campaña, hizo un pacto con **el
Wekufe**, la criatura maléfica de la
peste. El demonio le presta sus muertos y sus espíritus, y a cambio se alimenta de la peste y de la
destrucción que trae la campaña. Por eso los **apestados** (soldados muertos de peste y levantados)
y los **chonchones** pelean del lado del ejército. Todos son aliados y se pueden mezclar en un mismo
combate.

## Los dos pedidos (decidido)

Todos están en el mismo pueblo. Dos personas le piden a Inti cosas distintas, y las dos tienen razón:

- **El cacique:** hay que **matar a Roca**. Sin él se acaba la guerra y se rompe el pacto.
- **La madre del niño enfermo:** el monstruo está demasiado fuerte por todas las muertes. Para quitar la peste hay
  que **atacar al demonio**, y con eso el pueblo va a poder lograr lo demás.

Son **dos arcos separados**: Inti elige un camino, y matar a Roca o matar al demonio termina el
arco por ese lado.

Inti escucha ambos pedidos en cualquier orden y elige al salir del campamento. El cacique espera a la izquierda y la madre sostiene a su hijo junto al camino de la derecha.

## Cómo se juega: un recorrido (decidido)

No es por misiones: es desafío. Lo difícil es **atravesar el camino** hasta Roca o el demonio:
hay que aprender a pelear y llegar con recursos.

Para empezar (el usuario, 27/10/2026), **un jefe intermedio de cada lado** y el final:

```
Pueblo: el cacique (Roca) o la madre (el Wekufe) → elegís camino
  │
  ├─ Tramo 1: 1 o 2 habitaciones → JEFE 1
  │                                  └─ mejora al matarlo
  ├─ Tramo 2: 2 a 4 habitaciones (dificultad en aumento)
  │            └─ mejora en el medio
  │                                  └─ mejora antes de entrar al jefe
  └─ JEFE FINAL: ROCA / EL WEKUFE
Si morís → Küyen te devuelve al pueblo, todo de cero
```

- **Tres mejoras por recorrido:** al matar al primer jefe, a mitad del segundo tramo y antes de
  entrar al jefe final.
- **Las mejoras te las da siempre Ayelén** («alegría»), una mujer mapuche que te ayuda, por ahora la
  misma en los dos caminos. Elegido por el usuario: un nombre mapuche muy usado hoy.
- **Las habitaciones son escenarios fijos que se repiten con enemigos al azar**, y la cantidad de
  cada tramo también sale al azar dentro de lo dicho. Algunos lugares se hacen más estrechos (un
  apestado tapando el paso, un charco que cubre todo el ancho).
- **Los enemigos se mezclan**: fusileros, apestados, chonchones y los que vengan, porque todos son
  aliados del pacto. (Se eliminó la regla de que los chonchones no convivían con los fusileros.)
- **Si Inti muere, el recorrido arranca de cero.** Lo que se gana **dura solo ese recorrido**.

**Propuesta para armar los encuentros:** cada habitación tiene un presupuesto de dificultad que
crece (la primera vale «3 fusileros», la última «2 apestados, 4 fusileros y chonchones»), y el
juego lo gasta al azar entre los enemigos que tocan.

## Las recompensas (a pensar mejor)

Al estilo de Hades: te ofrecen elegir entre algunas cosas, que van alternando. Por ahora son tres por
recorrido (ver arriba) y te las da Ayelén. Lo dicho hasta ahora:
una curación, maná, un arma. **Propuesta**, para ordenar ideas:

- **Lo inmediato:** curación, maná lleno, más vida máxima por lo que queda del recorrido.
- **Mejoras de sus poderes:** el rayo más grande o más seguido, orbes que atraviesan, la curación
  que además da maná, inmunidad al veneno.
- **Armas o formas de ataque nuevas:** orbes que se dividen, un golpe cuerpo a cuerpo con la rama.

Falta decidir cuántas se ofrecen por vez, cómo se eligen (con el mouse y con el joystick) y cómo
conviven con el crecimiento (experiencia, niveles) y los ítems que ya existen.

## Cuando Inti muere: Küyen (decidido)

Al morir no hay solo una pantalla de derrota: se cuenta lo que pasó («el demonio arrasó el pueblo»,
«la columna pasó»), **pero Küyen, la luna, le da a Inti una oportunidad más**, y el recorrido vuelve
a empezar. Es la explicación del reinicio dentro de la historia: el ciclo de la luna es volver a
empezar, y cada noche es otra oportunidad. Elegida por el usuario el 27/10/2026 entre Ñuke Mapu,
Pillán y Küyen.

La luna ilumina el pueblo y la luz recorre el arrayán. La [secuencia de regreso](campamento.md#el-regreso-de-küyen) se acorta después de la primera muerte en la pestaña. Inti vuelve sin conservar progreso.

## Los enemigos

Hechos y en el juego:

- **Soldado de frontera** (1879): fusil de retrocarga, tira de lejos y seguido, bayoneta de cerca.
  Una vez que la ve, la caza a casi su paso.
- **El apestado** ([ficha](../../personajes/apestado.md)): el tanque. Sale de la tierra cerca de ella,
  golpe de 3, carga, y un vómito que deja un charco que frena y envenena. Si queda atrás, se hunde y
  vuelve a salir delante de ella.
- **El chonchón**: del arco anterior de Inti; vuelve como aliado del pacto.

Ideas (propuesta), que pueden ser enemigos comunes o jefes según el tramo:

- **El baqueano de las boleadoras**: rápido, a facón; sus boleadoras atan las piernas de Inti.
- **El lancero de caballería**: pasadas a caballo en línea recta; si le matás el caballo, sigue a pie.
- **Los artilleros del Krupp**: el cañón marca zonas donde caen los obuses; hay que callarlo.

## Los jefes

Por ahora, **un jefe intermedio por camino** y el final (decidido).

### El final del camino de Roca: su batería Krupp (decidido)

**Es muy importante que el jefe final sea Roca** (el usuario). Su pelea es la de su batería: la
pelea en la que, además de pelear, hay algo más.

**Dos fases, sin chonchones**: es una pelea del ejército. **La batería no se ve** (ni loma ni cañón):
es una mecánica sobre el mapa. A partes del lugar les cae una batería de cañonazos: el piso se marca
y a los dos segundos caen los obuses (explosión, fuego, humo). Quedarse quieta mata.

Lo único que se ve de ellos es, al entrar, **el mismísimo Julio Argentino Roca**, que te grita:

> «¡Conocerán la pólvora, mapuches traga plomo! ¡Traguen plomo!»

Las dos fases (el usuario):

1. **La batería.** Roca te ataca con los cañonazos, desde lejos. Es el desafío de la pelea: los
   cañonazos vienen en salvas de dos clases, **una zona grande concentrada** o **muchos desperdigados**
   por el lugar.
2. **Roca salta a la batalla** y te pelea él mismo. Los cañonazos siguen, pero **distintos: en zonas
   más chicas y muchos menos**, porque ahora el peligro es él.

- **En la primera fase hay enemigos que te atacan** mientras caen los cañonazos: es clave (el usuario).
- **Los obuses también lastiman a los enemigos**: a los suyos (soldados, apestados), no solo a Inti.
- **Para pasar de fase hay que matar al observador y a todos los enemigos iniciales**, que no reviven (el usuario, 28/10/2026; muerto el observador, los apestados que quedan bajo tierra salen junto a ella) (elegido por el usuario): un soldado con catalejo
  y banderas que le marca a la batería dónde tirar, **y que corre rápido**: hay que meterse bajo el
  fuego para alcanzarlo. Cuando cae, la batería queda ciega, **vuelve a verse Roca**, que dice:

  > «¡Inútiles! Si quiero el desierto limpio, voy a tener que limpiarlo yo mismo. ¡Ni tu luna te va a
  > salvar ahora!»

  y salta a la batalla: **cae de lo alto al claro y aterriza fuerte**, el suelo vibra (cámara y
  joystick) y levanta polvo (el usuario, 28/10/2026: el Hard Landing de Mixamo, su `aterrizaje`; en
  modelos, `caida`).
- **Cómo pelea Roca en la segunda fase** (decidido):
  - **Revólver:** una ráfaga en cono, varios tiros abiertos que se esquivan saliendo del cono.
  - **Sable:** de cerca, con un **alcance considerable**, y una **carga con el destello rojo** de los
    realistas (la estocada a fondo del capitán realista: el aviso rojo, y se tira encima).
  - **Llama a la batería:** levanta el sable y cae una salva, chica, sobre donde está ella.
  - **Pendiente (el usuario, 29/10/2026):** cuando Roca habla, primero aparece su retrato con el
    texto, como en las conversaciones (beads arg-f8r); y el camino por donde ella entra al claro se
    cierra con fuego (arg-2j6).
  - **En el juego desde el 28/10/2026** (sin enemigos nuevos todavía en la fase 2: el usuario quiere sumarle).
  - **Escapa cuando muere:** al quedarse sin vida no cae, se retira. Cómo es su retirada está por
    ver (anotado para después).

**Si lo vencés, no lo matás: Roca escapa.**

Falta definir: cuándo termina la primera fase (sobrevivir un tiempo, vencer a la escolta), cómo pelea
Roca en la segunda (y si los cañonazos siguen cayendo), y qué queda roto cuando escapa (la guerra,
el pacto).

**Hecho hasta ahora (28/10/2026)**, a la vista en `modelos.html`:

- **Roca** (`assets/roca/3d`): concepto D (canoso, bicornio con penacho, banda celeste y blanca), con
  las animaciones del capitán, un revólver grande (`props.revolver`), su sablazo (Sword And Shield
  Slash), la señal a la batería hecha a mano (`senal`) y la ráfaga en abanico (`rafaga`) con balas
  trazadoras.
- **El observador** (`assets/observador/3d`): banderas roja y blanca, reposo, carrera, señas hechas a
  mano y la muerte del fusilero (falta que suelte las banderas).
- **La batería** (`tropa/battery.ts`, `three/battery.ts`): salvas desperdigada (sin superponerse),
  concentrada y la de Roca (concentrada, la mitad de ancha); aviso con el círculo rojo que se llena,
  explosión, humo, cráter distinto cada vez y sacudida de cámara.

Falta: meterlo al juego (el cerebro de Roca y del observador, las fases, el daño de los obuses, la
vibración del joystick), la retirada de Roca y la habitación.

### El jefe intermedio del camino de Roca

Por definir. Propuestas que quedaron: el baqueano de las boleadoras (con perros y una segunda fase
escondido en el monte) o el comandante de caballería.

### El final del camino del demonio: el Wekufe

Una pelea pura, alimentado por la peste y la destrucción. Diseño acordado con el usuario el
29/10/2026:

- **El lugar:** una cueva oscura y húmeda (piedra mojada, goteras, charcos de agua), con poca luz.
- **Fase 1, los poseídos:** en la cueva hay tres apestados tirados. El Wekufe, hecho humo, se mete
  en uno y lo transforma: crece, se pone negro y humeante, ojos rojos, asoman cuernos. El poseído
  tiene más vida y **se mueve más rápido** que un apestado, sigue tirando **el ataque básico** del
  apestado y suma **un salto con golpe al piso** donde está ella. Al matarlo, el humo sale y se
  mete en el siguiente. Hay que matar a los tres.
- **Fase 2, el Wekufe:** una **sombra que flota, con cuernos y ojos rojos**; de la cintura para
  abajo es una cola de humo.
  - **Se hace humo y aparece al lado de ella con un zarpazo** (el humo se junta antes donde va a
    salir, para que se pueda esquivar). La animación se compone: algo de Mixamo con mucho efecto de
    humo, luz roja y movimiento.
  - **Nube de espíritus:** almas que giran a su alrededor y dañan mientras ella esté cerca.
  - **Fuego rojo demoníaco:** una bola lenta que la sigue y dobla poco; se esquiva rodando a último
    momento.
  - **Al morir** su humo se disipa.
- **Sacado por ahora (el usuario):** que se cure con charcos de peste, y quemar los cuerpos
  tirados antes de que los posea. Se verá después.

### El jefe intermedio del camino del demonio

Por definir. Propuestas: el kalku, cuya cabeza vuela como un chonchón gigante; o el coronel apestado.

## Lo que falta decidir

1. **Pendientes, para después de Roca:** los otros jefes: el intermedio del camino de Roca y el
   intermedio del camino del demonio (el Wekufe ya está diseñado).
2. El próximo enemigo (baqueano, lancero o artilleros).
3. Las recompensas: cuáles, cuántas por vez y cómo se eligen.
4. Las habitaciones: cuántas, cómo son y cómo se pasa de una a la siguiente.
5. Los diálogos finales del cacique y de la madre.
