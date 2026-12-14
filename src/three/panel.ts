import GUI from 'lil-gui';
import { AMBIENCES, CLEAN, HARSH, DEPTH, STAGE_TWO, STAGE_THREE, STAGE_FOUR, STAGE_FIVE, TINIEBLAS, STAGE_EIGHT, STAGE_NINE, STAGE_14A, STAGE_14B, LOOK, type Look } from './look';
import type { View } from './view';

// A panel for tuning the look by hand: every number in it, grouped, put into effect as it is
// moved. What is tuned is kept in this browser, and "Copiar config" copies it as JSON, to be
// pasted to Claude and made the game's own. P shows and hides it (L in the game, where P shows
// the collision boxes).

// A new name whenever the game's own look changes, so what was kept from before does not hide it.
const KEPT = '1810.3d.look.14';

/** Values kept from before that were the game's own then and have changed since: taken as unset. */
const STALE: Partial<Record<keyof Look, unknown[]>> = { rollTime: [0.8, 1.0, 1.4], rollDistance: [170, 190, 220] };

function kept(): Partial<Look> {
  try {
    const current = localStorage.getItem(KEPT);
    const previous = current ?? localStorage.getItem('1810.3d.look.13');
    const was = JSON.parse(previous ?? localStorage.getItem('1810.3d.look.12') ?? '{}') as Partial<Look>;
    if (current === null && was.poseFps === 18) delete was.poseFps;
    if (previous === null && was.rim === 0.7) delete was.rim;
    for (const [key, old] of Object.entries(STALE) as [keyof Look, unknown[]][]) {
      if (old.includes(was[key])) delete was[key];
    }
    // Migrate only the former defaults, keeping custom sliders and earlier styles.
    if (was.grade === undefined && was.combatFX === STAGE_NINE.combatFX) {
      for (const key of ['contrast', 'crush', 'gamma', 'ordered', 'vignette'] as const) {
        if (was[key] === STAGE_NINE[key]) delete was[key];
      }
    } else if (was.grade === undefined && was.regional !== undefined) was.grade = 0;
    return was;
  } catch {
    return {};
  }
}

interface PanelOptions {
  preview14B?: boolean;
  key?: string;
  hidden?: boolean;
  travel?: { choices: Record<string, string>; go: (key: string) => void };
}

export function mountPanel(view: View, { key = 'KeyP', hidden = false, preview14B = false, travel }: PanelOptions = {}): GUI {
  const look: Look = preview14B
    ? { ...LOOK, ...STAGE_14B, ...AMBIENCES.Noche, far: 1.22 }
    : { ...LOOK, ...kept() };
  const gui = new GUI({ title: `Look (${key.slice(3)})`, width: 300 });
  if (hidden) gui.hide();
  const changed = () => {
    view.apply(look);
    if (preview14B) return;
    try { localStorage.setItem(KEPT, JSON.stringify(look)); } catch { /* kept for this sitting only */ }
  };

  // The keys go back to the game as soon as a control has been set: held by a slider or a
  // checkbox, they never reached it, and the canvas had to be clicked to play on. A number being
  // typed keeps them until Enter, or until it is left.
  const release = () => {
    const held = document.activeElement as HTMLElement | null;
    if (held && gui.domElement.contains(held)) held.blur();
  };
  gui.onFinishChange(release);
  gui.domElement.addEventListener('pointerup', e => {
    // Opening a native select also fires pointerup. Wait for its change event.
    if ((e.target as Element).closest('select, input[type="text"]')) return;
    setTimeout(release, 0);
  });

  const trip = { to: '' };
  if (travel) {
    const jump = gui.add(trip, 'to', { 'Elegir destino…': '', ...travel.choices }).name('Ir a zona');
    jump.onChange((code: string) => {
      if (code) travel.go(code);
      trip.to = '';
      jump.updateDisplay();
    });
  }
  const styles = { 'Etapa 14B': STAGE_14B, 'Etapa 14A': STAGE_14A, 'Etapa 9': STAGE_NINE, 'Etapa 8': STAGE_EIGHT, 'Etapa 6': TINIEBLAS, 'Etapa 5': STAGE_FIVE, 'Etapa 4': STAGE_FOUR, 'Etapa 3': STAGE_THREE, 'Etapa 2': STAGE_TWO, 'Etapa 1': DEPTH, Original: HARSH, Limpio: CLEAN };
  const environment = () => Object.entries(AMBIENCES).find(([, values]) =>
    Object.entries(values).every(([k, value]) => look[k as keyof Look] === value))?.[0] ?? 'Personalizado';
  const selected = () => {
    const ambient = AMBIENCES[environment() as keyof typeof AMBIENCES];
    return Object.entries(styles).find(([, values]) => {
      const keepTime = ambient && (values === STAGE_14A || values === STAGE_14B);
      return Object.entries(values).every(([k, value]) =>
        (keepTime && k in ambient) || look[k as keyof Look] === value);
    })?.[0] ?? 'Personalizado';
  };
  const style = { name: selected(), environment: environment() };
  gui.add(style, 'name', [...Object.keys(styles), 'Personalizado']).name('Estética').onChange((name: string) => {
    if (name in styles) {
      const preset = styles[name as keyof typeof styles];
      const ambient = AMBIENCES[style.environment as keyof typeof AMBIENCES];
      Object.assign(look, preset);
      if (ambient && (preset === STAGE_14A || preset === STAGE_14B)) Object.assign(look, ambient);
    }
    style.environment = environment();
    gui.controllersRecursive().forEach(c => c.updateDisplay());
    changed();
  }).listen();
  gui.add(style, 'environment', [...Object.keys(AMBIENCES), 'Personalizado']).name('Ambiente').onChange((name: string) => {
    if (name in AMBIENCES) Object.assign(look, AMBIENCES[name as keyof typeof AMBIENCES]);
    style.name = selected();
    gui.controllersRecursive().forEach(c => c.updateDisplay());
    changed();
  }).listen();
  gui.onChange(({ object }) => {
    if (object === style || object === trip) return;
    style.environment = environment();
    style.name = selected();
    changed();
  });

  const lighting = gui.addFolder('Iluminación 14B');
  lighting.add(look, 'fireGlow', 0, 1.5, 0.05).name('fuego y reflejos');
  lighting.add(look, 'spiritGlow', 0, 1.5, 0.05).name('aura sobrenatural');
  lighting.add(look, 'adaptation', 0, 1, 0.05).name('adaptación de vista');
  lighting.add(look, 'roomTone', 0, 1, 0.05).name('ámbar interior');
  gui.add(look, 'grade', 0, 1, 0.05).name('gradación de color');
  gui.add(look, 'regional', 0, 1, 0.05).name('identidad de zona');
  const plants = gui.addFolder('Vegetación y viento');
  plants.add(look, 'wind', 0, 1.5, 0.05).name('ráfagas y hojas');
  plants.add(look, 'brush', 0, 1, 0.05).name('roce con arbustos');
  plants.add(look, 'flatten', 0, 1, 0.01).name('pasto pisado');
  const terrain = gui.addFolder('Terreno');
  terrain.add(look, 'groundFX', 0, 1, 0.05).name('polvo, hojas y barro');
  terrain.add(look, 'reflections', 0, 1, 0.05).name('reflejos del agua');
  terrain.add(look, 'battleMud', 0, 1, 0.05).name('barro y charcos');
  terrain.add(look, 'soil', 0, 1, 0.05).name('suelo pintado');
  terrain.add(look, 'paths', 0, 1, 0.05).name('desgaste de caminos');
  terrain.add(look, 'cover', 0, 1, 0.05).name('pasto agrupado');
  terrain.add(look, 'pebbles', 0, 2, 0.05).name('piedritas');
  const weather = gui.addFolder('Atmósfera');
  weather.add(look, 'mist', 0, 1, 0.01).name('niebla baja');
  weather.addColor(look, 'mistColour').name('color de niebla');
  weather.add(look, 'drift', 0, 60, 1).name('viento');
  weather.add(look, 'shafts', 0, 1.5, 0.01).name('rayos solares');
  weather.add(look, 'motes', 0, 1, 0.01).name('polvo');
  weather.add(look, 'ordered', 0, 1, 0.01).name('dithering selectivo');
  weather.add(look, 'lamps', 0, 3, 0.05).name('luces del escenario');
  weather.add(look, 'flicker', 0, 0.4, 0.01).name('parpadeo');
  const actors = gui.addFolder('Personajes');
  actors.add(look, 'rim', 0, 1.5, 0.05).name('luz de borde');
  actors.add(look, 'highlights', 0, 1.5, 0.05).name('reflejos y materiales');
  actors.add(look, 'fabrics', 0, 1, 0.05).name('volumen de la ropa');
  actors.add(look, 'finishDetail', 0, 1, 0.05).name('metal, madera y cuero');
  actors.add(look, 'bootShade', 0, 1, 0.05).name('sombra de contacto');
  actors.add(look, 'separation', 0, 1, 0.05).name('separación del fondo');
  actors.add(look, 'poseFps', { '12 FPS': 12, '18 FPS': 18, '24 FPS': 24, '60 FPS': 60, 'Sin límite': 0 }).name('poses');

  const pixels = gui.addFolder('Píxel y bordes');
  pixels.add(look, 'pixel', 1, 8, 1).name('tamaño del píxel');
  pixels.add(look, 'far', 0.5, 4, 0.05).name('alejamiento de la cámara');
  pixels.add(look, 'creases', 0, 2, 0.01).name('bordes: pliegues');
  pixels.add(look, 'outlines', 0, 2, 0.01).name('bordes: contorno');

  const light = gui.addFolder('Luz');
  light.add(look, 'sunStrength', 0, 6, 0.05).name('sol: fuerza');
  light.addColor(look, 'sunColour').name('sol: color');
  light.add(look, 'sunRound', -180, 180, 1).name('sol: giro (°)');
  light.add(look, 'sunHigh', 5, 90, 1).name('sol: altura (°)');
  light.add(look, 'ao', 0, 1, 0.01).name('oclusión ambiental');
  light.add(look, 'aoRadius', 4, 32, 1).name('radio de oclusión');
  light.add(look, 'shadows').name('sombras');
  light.add(look, 'skyStrength', 0, 4, 0.05).name('cielo: fuerza');
  light.addColor(look, 'skyColour').name('cielo: color');
  light.addColor(look, 'groundColour').name('rebote del suelo');
  light.add(look, 'steps', 1, 8, 1).name('escalones de luz');
  light.add(look, 'darkest', 0, 1, 0.01).name('escalón más oscuro');

  const colour = gui.addFolder('Color');
  colour.add(look, 'brightness', -0.5, 0.5, 0.01).name('brillo');
  colour.add(look, 'contrast', 0.3, 2, 0.01).name('contraste');
  colour.add(look, 'saturation', 0, 2, 0.01).name('saturación');
  colour.add(look, 'gamma', 0.4, 2.5, 0.01).name('gamma');
  colour.addColor(look, 'shadeColour').name('tinte en sombras');
  colour.add(look, 'shade', 0, 1, 0.01).name('tinte en sombras: cuánto');
  colour.addColor(look, 'lightColour').name('tinte en luces');
  colour.add(look, 'light', 0, 1, 0.01).name('tinte en luces: cuánto');
  colour.add(look, 'crush', 0, 1, 0.01).name('negros aplastados');
  colour.addColor(look, 'murkColour').name('velo: color');
  colour.add(look, 'murk', 0, 1, 0.01).name('velo: cuánto');
  colour.addColor(look, 'grimeColour').name('mugre: color');
  colour.add(look, 'grime', 0, 1.5, 0.01).name('mugre: cuánto');
  colour.add(look, 'reds', 0, 1, 0.01).name('rojos que resaltan');

  const air = gui.addFolder('Aire');
  air.add(look, 'clouds', 0, 1, 0.01).name('sombras de nubes');
  air.add(look, 'cloudSize', 200, 3000, 10).name('nubes: tamaño');
  air.add(look, 'cloudSpeed', 0, 100, 1).name('nubes: velocidad');
  air.add(look, 'haze', 0, 0.6, 0.01).name('bruma');
  air.addColor(look, 'hazeColour').name('bruma: color');
  air.add(look, 'bloom', 0, 3, 0.01).name('brillo de lo que quema');
  air.add(look, 'bloomFrom', 0, 2, 0.01).name('brillo: desde qué luz');

  const palette = gui.addFolder('Paleta y tramado');
  palette.add(look, 'levels', 0, 32, 1).name('niveles por canal (0: sin)');
  palette.add(look, 'dither', 0, 2, 0.01).name('tramado');

  const lens = gui.addFolder('Grano y lente');
  lens.add(look, 'grain', 0, 0.5, 0.005).name('grano');
  lens.add(look, 'grainMoves').name('grano animado');
  lens.add(look, 'vignette', 0, 2, 0.01).name('viñeta');
  lens.add(look, 'aberration', 0, 6, 0.05).name('aberración cromática');
  lens.add(look, 'bulge', 0, 0.5, 0.005).name('curvatura (CRT)');
  lens.add(look, 'scanlines', 0, 1, 0.01).name('líneas de barrido');

  const effects = gui.addFolder('Efectos');
  effects.add(look, 'trail').name('estela del sable');

  const moving = gui.addFolder('Movimiento');
  moving.add(look, 'speed', 40, 260, 1).name('velocidad');

  const roll = gui.addFolder('Rodada');
  roll.add(look, 'rollTime', 0.3, 1.6, 0.05).name('duración (s)');
  roll.add(look, 'rollDistance', 40, 320, 5).name('distancia');

  const impact = gui.addFolder('Impacto');
  impact.add(look, 'impactFacesStriker').name('mira a quien golpea');
  impact.add(look, 'impactFrom', 0, 20, 0.5).name('tamaño inicial');
  impact.add(look, 'impactTo', 2, 60, 0.5).name('tamaño final');
  impact.add(look, 'impactBand', 0.02, 0.9, 0.01).name('grosor');
  impact.add(look, 'combatFX', 0, 1, 0.05).name('efectos de combate');
  impact.add(look, 'impactLife', 0.05, 1, 0.01).name('duración (s)');
  impact.addColor(look, 'impactColour').name('color');
  impact.addColor(look, 'impactGlowColour').name('brillo: color');
  impact.add(look, 'impactGlow', 0, 1.5, 0.01).name('brillo: fuerza');
  impact.add(look, 'impactGlowWider', 1, 2.5, 0.01).name('brillo: ancho');
  impact.add(look, 'impactGlowBand', 0.05, 1, 0.01).name('brillo: grosor');

  const actions = {
    copiar: async () => {
      const text = JSON.stringify(look, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        copy.name('¡Copiada!');
      } catch {
        // Without the clipboard: shown to be copied by hand.
        prompt('Copiá esta config:', text);
      }
      setTimeout(() => copy.name('Copiar config'), 1500);
    },
    restablecer: () => {
      Object.assign(look, LOOK);
      style.environment = environment();
      style.name = selected();
      gui.controllersRecursive().forEach(c => c.updateDisplay());
      changed();
    },
  };
  const copy = gui.add(actions, 'copiar').name('Copiar config');
  gui.add(actions, 'restablecer').name('Volver a lo de antes');

  changed();
  addEventListener('keydown', e => {
    if (e.code === key && !e.repeat && (e.target as { tagName?: string } | null)?.tagName !== 'INPUT') gui.show(gui._hidden);
  });
  return gui;
}
