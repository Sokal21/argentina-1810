// Simula callbacks de pantalla con el mismo TimeStep instalado que usa el juego.
global.window = { performance: { now: () => 0 } };
const TimeStep = require('phaser/src/core/TimeStep');
for (const hz of [50, 59.94, 60, 60.1, 90, 120, 144]) {
  const loop = new TimeStep({}, { limit: 30 });
  let frames = 0;
  loop.raf.start = () => {};
  loop.start(() => frames++);
  loop.lastTime = 0;
  loop.nextFpsUpdate = 1000;
  for (let i = 1; i <= Math.round(60 * hz); i++) {
    loop.stepLimitFPS(Math.round((i * 10000) / hz) / 10);
  }
  console.log({ hz, callbacksPorSegundo: +(frames / 60).toFixed(2), actualFps: +loop.actualFps.toFixed(2) });
}
