import './intiEnding.css';

const endings = {
  roca: {
    title: 'La columna se retira',
    art: 'la-columna-sol',
    story: 'Roca dio la orden de retirada. Cuando Inti volvió a la loma, el cacique ya había clavado el primer poste de una casa nueva.',
    voice: '«Vení, Inti. Sosteneme esta punta.»',
  },
  wekufe: {
    title: 'El bosque vuelve a cantar',
    art: 'la-ultima-esperanza-cielo-bruma',
    story: 'El Wekufe se hundió en la tierra. Esa noche, la fiebre cedió en el pueblo. Al alba, la niña abrió los ojos y le apretó la mano a su madre.',
    voice: '«Mamá… ¿escuchás los pájaros?»',
  },
};

export type IntiPath = keyof typeof endings;

export function showIntiEnding(path: IntiPath) {
  const end = endings[path];
  const screen = document.createElement('div');
  screen.id = 'inti-ending';
  screen.className = path;
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-modal', 'true');
  screen.setAttribute('aria-labelledby', 'victory');
  screen.style.backgroundImage = `url("historia/inti/${end.art}.png")`;
  screen.innerHTML = `<section>
    <h1 id="victory">¡Ganaste!</h1>
    <h2>${end.title}</h2>
    <p>${end.story}</p>
    <p><em>${end.voice}</em></p>
    <footer><button>Volver al campamento</button><button>Menú principal</button></footer>
  </section>`;
  const [camp, menu] = screen.querySelectorAll('button');
  camp.onclick = () => location.replace(location.pathname + '?jugar=inti');
  menu.onclick = () => location.replace(location.pathname);
  document.body.appendChild(screen);
  camp.focus({ preventScroll: true });
  return () => screen.remove();
}
