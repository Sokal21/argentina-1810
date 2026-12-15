import { instagramLink, SUPPORT_LINKS } from './support';
const get = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const menu = get('#menu');
const header = get('header');
function toggleMenu(open: boolean) {
  header.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.onclick = () => toggleMenu(!header.classList.contains('open'));
document.addEventListener('click', event => {
  if (!menu.contains(event.target as Node)) toggleMenu(false);
});
const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('nav a'));
const sections = links.map(link => get(link.hash));
function markSection() {
  const current = sections.filter(s => s.getBoundingClientRect().top <= innerHeight * 0.4).length - 1;
  links.forEach((link, i) => link.classList.toggle('active', i === current));
}
window.addEventListener('scroll', markSection, { passive: true });
markSection();

let timer: number;
function notice(message: string) {
  const status = get('#status');
  status.textContent = message;
  clearTimeout(timer);
  timer = window.setTimeout(() => status.textContent = '', 3000);
}
const music = get<HTMLAudioElement>('audio');
const sound = get('#music');
music.volume = 0.38;
music.onplay = music.onpause = () => sound.setAttribute('aria-pressed', String(!music.paused));
sound.onclick = async () => {
  if (!music.paused) return music.pause();
  try { await music.play(); } catch { notice('No se pudo reproducir la música.'); }
};
get('#share').onclick = async () => {
  const url = location.href.split('#')[0];
  try {
    if (navigator.share) return await navigator.share({ title: '1810: Argentina', url });
    await navigator.clipboard.writeText(url);
    notice('¡Enlace copiado!');
  } catch (error) {
    if (!(error instanceof Error && error.name === 'AbortError')) window.prompt('Copiá el enlace', url);
  }
};

const gallery = get<HTMLDialogElement>('dialog');
const shots = Array.from(document.querySelectorAll<HTMLImageElement>('.shots img'));
let index = 0;
function show(n: number) {
  index = (n + shots.length) % shots.length;
  const large = get<HTMLImageElement>('#large');
  large.src = shots[index].src;
  large.alt = shots[index].alt;
  get('dialog span').textContent = large.alt;
  if (!gallery.open) gallery.showModal();
}
shots.forEach((shot, i) => shot.parentElement!.onclick = () => show(i));
get('#prev').onclick = () => show(index - 1);
get('#next').onclick = () => show(index + 1);
get('#close').onclick = () => gallery.close();
gallery.onclick = e => { if (e.target === gallery) gallery.close(); };
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') toggleMenu(false);
  if (!gallery.open) return;
  if (e.key === 'ArrowRight') show(index + 1);
  if (e.key === 'ArrowLeft') show(index - 1);
});

document.querySelectorAll<HTMLAnchorElement>('.cafecito').forEach(link => {
  link.href = SUPPORT_LINKS.cafecito;
});

const selectors = document.querySelectorAll<HTMLButtonElement>('.selector button');
selectors.forEach(button => {
  button.onclick = () => {
    selectors.forEach(choice => {
      const selected = choice === button;
      choice.setAttribute('aria-pressed', String(selected));
      get('#' + choice.getAttribute('aria-controls')).hidden = !selected;
    });
  };
});
document.querySelectorAll<HTMLElement>('.book').forEach(book => {
  const powers = book.querySelectorAll<HTMLButtonElement>('.powers button');
  powers.forEach(button => {
    button.onclick = () => {
      powers.forEach(power => power.setAttribute('aria-pressed', String(power === button)));
      book.querySelector('.info')!.textContent = button.dataset.info!;
    };
  });
});

get('footer span').after(instagramLink());
