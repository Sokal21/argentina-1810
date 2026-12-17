import { GIFTS, type Blessing, type RunItems } from '../machi/blessings';
import './chooseBlessing.css';

const atlas = ['basic', 'life', 'flow', 'storm', 'moon', 'harvest', 'spring', 'second', 'ultimate'];

export function giftIcon(key: Blessing) {
  const icon = GIFTS[key].icon;
  const index = atlas.indexOf(icon);
  const art = document.createElement('span');
  art.className = 'gift-icon';
  art.style.background = index < 0
    ? `url("hud/iconos/${icon}.png") center / contain no-repeat`
    : `url("hud/iconos/bendiciones.png") ${index % 3 * 50}% ${Math.floor(index / 3) * 50}% / 300% 300% no-repeat`;
  if (key === 'lunar') art.style.backgroundColor = '#06212d';
  return art;
}

export function chooseBlessing(run: RunItems, done: (item: Blessing) => void) {
  const root = document.createElement('div');
  root.id = 'blessings';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'gift-title');
  root.innerHTML = `<section>
    <header>
      <div class="milestone">Sala ${run.nextRoom} de ${run.rooms}</div>
      <h1 id="gift-title">Elegí un objeto</h1>
      <div class="voice">El viajero · «${['El bosque me avisó que venías, Inti.', 'Otra vez se cruzan nuestros pasos.', 'Ya falta poco. Confiá en tu fuerza.'][run.chosen.length]}»</div>
    </header>
    <div class="gifts"></div>
    <footer>Elegí uno para este recorrido</footer>
  </section>`;
  const clear = () => {
    window.removeEventListener('keydown', keys, true);
    root.remove();
  };
  const buttons = run.items.map((key, i) => {
    const gift = GIFTS[key];
    const card = document.createElement('button');
    card.type = 'button';
    if (key === 'lunar') card.className = 'lunar';
    card.innerHTML = `<span class="number">${i + 1}</span>
      <strong>${gift.name}</strong><span class="effect">${gift.text}</span>`;
    card.querySelector('strong')!.before(giftIcon(key));
    card.onclick = () => { if (card.isConnected) { clear(); done(key); } };
    return card;
  });
  root.querySelector('.gifts')!.replaceChildren(...buttons);
  function keys(e: KeyboardEvent) {
    e.stopImmediatePropagation();
    e.preventDefault();
    if (e.repeat) return;
    const i = buttons.findIndex(b => b === document.activeElement);
    if (['ArrowRight', 'ArrowDown', 'Tab', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
      const back = e.shiftKey || e.key === 'ArrowLeft' || e.key === 'ArrowUp';
      buttons[(i + (back ? 2 : 1)) % 3].focus();
    } else if (e.key === 'Enter' || e.key === ' ') buttons[i]?.click();
    else if (/^[123]$/.test(e.key)) buttons[Number(e.key) - 1].click();
  }
  document.body.appendChild(root);
  window.addEventListener('keydown', keys, true);
  buttons[0].focus({ preventScroll: true });
  return clear;
}
