import type Phaser from 'phaser';
import { ITEMS, PLACES } from './machi/pack';
import type { Npc } from './npc/npc';
import { pad } from './pad';
import type { GameScene } from './scenes/GameScene';
import { key, touch } from './touch';

// Buying from someone: their display case, as in the old dungeon games. A
// cabinet of dark wood with what they sell set out in its compartments, their
// name on the board above and what the hero has to spend on the plank below.
// Whatever is pointed at brings up a small board beside it: what it is, what
// it does and what it costs. The cabinet is a picture drawn
// empty; the compartments and what stands in them are laid over it. T opens
// it beside whoever sells, and the game stands still behind it.

const CASE = {
  src: 'hud/escaparate.png', w: 323, h: 219,
  sign: { x: 90, y: 2, w: 142, h: 30 },
  back: { x: 54, y: 46, w: 212, h: 102 },
  plank: { x: 40, y: 187, w: 244, h: 28 },
  // The compartments: how many across and down, and the side of one with the gap to the next.
  cols: 6, rows: 3, cell: 28, gap: 4,
};

const STYLE = `
  #shop {
    position: fixed; inset: 0; z-index: 26; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
    background: rgba(12, 10, 8, .78); user-select: none; color: #f0e3c4;
    font: 21px/1.1 'Jacquard 12', Georgia, serif; letter-spacing: .01em; text-shadow: 0 2px 0 #1a120c;
  }
  body.touch #shop { overflow-y: auto; justify-content: safe center; padding: 6px 0; gap: 6px; }
  body.touch #shop .leave { flex: none; margin: 4px 0; }
  body.touch #shop .how { text-align: center; max-width: 94vw; }
  #shop[hidden] { display: none; }
  #shop .case { position: relative; flex: none; background-size: 100% 100%; image-rendering: pixelated; }
  #shop .part { position: absolute; }
  #shop img { image-rendering: pixelated; }
  #shop .sign { display: flex; align-items: center; justify-content: center; color: #f0e3c4; }
  #shop .grid { display: grid; grid-template-columns: repeat(var(--cols), calc(var(--cell) * var(--k) * 1px)); gap: calc(var(--gap) * var(--k) * 1px); align-content: center; justify-content: center; }
  #shop .cell {
    all: unset; position: relative; width: calc(var(--cell) * var(--k) * 1px); height: calc(var(--cell) * var(--k) * 1px);
    display: flex; align-items: center; justify-content: center;
    background: url(hud/casilla.png) 0 0 / 200% 100% no-repeat; image-rendering: pixelated;
  }
  #shop .cell.full { cursor: pointer; }
  /* Chosen with the gamepad, it looks as pointed at, and needs no outline of its own. */
  #shop .cell.full:hover, #shop .cell.full:focus-visible, #shop .cell.full.pad-chosen { background-position: 100% 0; }
  #shop .cell.pad-chosen { outline: none !important; }
  #shop .cell.dear img { filter: saturate(.3) brightness(.6); }
  #shop .cell.had img { opacity: .45; }
  #shop .cell .n { position: absolute; right: calc(4px * var(--k)); bottom: calc(2px * var(--k)); font-size: 21px; line-height: 1; color: #8fd18a; }
  #shop .plank { display: flex; flex-direction: column; justify-content: center; padding: 0 calc(5px * var(--k)); box-sizing: border-box; color: #2a1d12; text-shadow: none; }
  #shop .plank .line { display: flex; justify-content: space-between; align-items: center; gap: 10px; white-space: nowrap; }
  #shop .plank .price, #shop .plank .gold { display: flex; align-items: center; gap: 4px; }
  #shop .plank .dear { color: #7a2416; }
  #shop .plank .does { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #4a3520; }
  /* What is pointed at, on a small board of its own beside it: its name, what kind of thing it is,
     what it does and what it costs. */
  #shop .tip {
    position: absolute; z-index: 2; width: max-content; max-width: calc(120px * var(--k)); padding: 6px 10px 7px; pointer-events: none;
    background: #1c140e; box-shadow: 0 0 0 2px #7a5a36, 0 0 0 4px #0a0807, 4px 6px 0 4px rgba(0, 0, 0, .45);
  }
  #shop .tip b { display: block; font-weight: normal; color: #e2c478; }
  #shop .tip i { display: block; font-style: normal; color: #8f8168; }
  #shop .tip p { margin: 4px 0; color: #f0e3c4; white-space: normal; }
  #shop .tip .cost { display: flex; align-items: center; gap: 4px; color: #f0e3c4; }
  #shop .tip .cost.dear { color: #e0604a; }
  #shop .tip .cost.had { color: #8f8168; }
  #shop .foot { color: #8f8168; text-shadow: none; }
  #shop .foot.how { max-width: 92vw; text-align: center; }
  #shop .leave { margin-top: 4px; }
`;

/** Puts the price list there to be opened beside whoever sells, over a game. */
export function mountShop(game: Phaser.Game): void {
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: STYLE }));
  const root = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'shop', hidden: true }));
  const scene = () => (game.scene.isActive('game') || game.scene.isPaused('game') ? game.scene.getScene('game') as GameScene : null);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };
  const pic = (src: string, k: number) => {
    const img = el('img', { src, alt: '' });
    img.addEventListener('load', () => { img.width = img.naturalWidth * k; });
    return img;
  };

  const leave = el('button', { className: 'leave', textContent: 'Volver' });
  leave.addEventListener('click', () => key('KeyT'));
  let seller: Npc | undefined;
  /** A word on what was last done. */
  let told = '';
  /** By touch: what was touched last. Touched once it is shown; touched again it is bought. */
  let picked: string | undefined;
  const draw = () => {
    const s = scene();
    if (!s || !seller) return;
    const pack = s.pack, hero = s.playing;
    const room = Math.min(innerWidth * 0.98 / CASE.w, (innerHeight - 90) * 0.96 / CASE.h);
    // In whole pixels of its own where it can be; on a screen too narrow for two to each, as wide as the screen.
    const k = room >= 2 ? Math.floor(room) : Math.max(1, room);
    const narrow = k < 2;
    const how = touch.on ? 'Tocá algo para verlo, y de nuevo para comprarlo.' : pad.on ? 'Elegí algo para verlo, Ⓐ para comprarlo.' : 'Señalá algo para verlo, clic para comprarlo.';
    const part = (name: string, at: { x: number; y: number; w: number; h: number }, ...kids: (Node | string)[]) =>
      el('div', { className: `part ${name}`, style: `left:${at.x * k}px;top:${at.y * k}px;width:${at.w * k}px;height:${at.h * k}px` } as never, ...kids);
    const coin = () => pic('cosas/moneda_chica.png', Math.min(k, 2));
    // The plank: what the hero has to spend, and a word on what was last done.
    const plank = part('plank', CASE.plank,
      el('div', { className: 'line' },
        el('span', {}, told || (narrow ? '' : how)),
        el('span', { className: 'gold' }, `Tenés ${pack.gold}`, coin())));
    // The small board that comes up beside whatever is pointed at.
    const board = el('div', { className: 'tip', hidden: true });
    const tip = (id?: string, cell?: HTMLElement) => {
      const item = id ? ITEMS[id] : undefined;
      board.hidden = !item || !cell;
      if (!item || !cell) return;
      const had = !!item.wear && pack.owned.has(item.id);
      const kind = item.wear ? PLACES[item.wear.place] : 'Se usa una vez';
      const [what, ...rest] = item.does.split(': ');
      board.replaceChildren(
        el('b', {}, item.name), el('i', {}, kind),
        el('p', {}, rest.length ? rest.join(': ').replace(/^./, c => c.toUpperCase()) : what),
        had ? el('span', { className: 'cost had' }, 'Ya lo tenés')
          : el('span', { className: `cost${pack.gold < s.priceOf(item.id) ? ' dear' : ''}` }, String(s.priceOf(item.id)), coin(), pack.gold < s.priceOf(item.id) ? ' · no te alcanza' : ''));
      // To the right of what is pointed at, or to its left when there is no room there.
      const room = cell.offsetLeft + cell.offsetWidth + 10 * k + board.offsetWidth < cell.parentElement!.offsetWidth + 60 * k;
      board.style.top = `${CASE.back.y * k + cell.offsetTop + 4 * k}px`;
      board.style.left = room ? `${CASE.back.x * k + cell.offsetLeft + cell.offsetWidth + 5 * k}px` : '';
      board.style.right = room ? '' : `${(CASE.w - CASE.back.x) * k - cell.offsetLeft + 5 * k}px`;
    };
    const stock = (seller.sells ?? []).map(id => ITEMS[id]).filter(item => item && (!item.only || item.only === hero));
    const cells = Array.from({ length: CASE.cols * CASE.rows }, (_, n) => {
      const item = stock[n];
      if (!item) return el('div', { className: 'cell' });
      const had = !!item.wear && pack.owned.has(item.id);
      const cell = el('button', { className: `cell full${had ? ' had' : pack.gold < s.priceOf(item.id) ? ' dear' : ''}`, ariaLabel: item.name }, pic(item.icon, k));
      if (pack.bag[item.id]) cell.append(el('span', { className: 'n' }, String(pack.bag[item.id])));
      cell.addEventListener('mousedown', e => e.preventDefault());
      if (!touch.on) {
        cell.addEventListener('mouseenter', () => tip(item.id, cell));
        cell.addEventListener('mouseleave', () => tip());
      }
      cell.addEventListener('click', () => {
        if (touch.on && picked !== item.id) { picked = item.id; told = ''; tip(item.id, cell); return; }
        // Each touch purchase needs its own preview, even on the same item.
        if (touch.on) picked = undefined;
        told = s.buy(item.id) ? `Comprado: ${item.name}.` : had ? 'Eso ya lo tenés.' : 'No te alcanza.';
        draw();
      });
      return cell;
    });
    root.replaceChildren(
      el('div', { className: 'case', style: `width:${CASE.w * k}px;height:${CASE.h * k}px;background-image:url(${CASE.src});--k:${k};--cols:${CASE.cols};--cell:${CASE.cell};--gap:${CASE.gap}` } as never,
        part('sign', CASE.sign, seller.name),
        part('grid', CASE.back, ...cells),
        plank, board),
      ...(narrow && !told ? [el('span', { className: 'foot how' }, how)] : []),
      touch.on ? leave : el('span', { className: 'foot' }, pad.on ? 'Ⓑ para volver' : 'T para volver'));
    // What was touched is still shown once the case is set out again.
    const again = picked ? cells[stock.findIndex(item => item.id === picked)] : undefined;
    if (again) tip(picked, again);
  };
  addEventListener('resize', () => { if (seller) draw(); });

  const close = () => {
    seller = undefined;
    picked = undefined;
    root.hidden = true;
    game.scene.resume('game');
  };
  addEventListener('keydown', e => {
    if (e.repeat || (e.target as { tagName?: string } | null)?.tagName === 'INPUT') return;
    if (seller && (e.code === 'KeyT' || e.code === 'Escape')) {
      // Escape closes this, and does not go on to open the pause menu.
      e.stopImmediatePropagation();
      close();
      return;
    }
    if (e.code !== 'KeyT') return;
    const s = scene();
    // Not while talking, nor while the game is stopped for something else; and only beside someone who sells.
    if (!s || document.body.classList.contains('talking') || game.scene.isPaused('game')) return;
    seller = s.seller;
    if (!seller) return;
    told = '';
    game.scene.pause('game');
    root.hidden = false;
    draw();
  }, true);
}
