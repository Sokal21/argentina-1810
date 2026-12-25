import { Lessons } from './lessons';
import { launch, playMode, type Playable } from './playMode';
import { touch } from './touch';
import { pad } from './pad';
import { load } from './save';
import { UPRIGHT } from './three/space';
import type { View } from './three/view';
import './tutorial.css';

export class Tutorial extends Lessons {
  private readonly panel = document.createElement('section');
  private marker?: HTMLElement;
  private last = '';
  private readonly heading = document.createElement('small');

  constructor(hero: Playable) {
    super(hero);
    this.panel.id = 'tutorial';
    this.panel.setAttribute('aria-live','polite');
    this.panel.append(this.heading);
    document.body.append(this.panel);
    this.update(0,0);
  }

  override update(dt: number, distance: number, incoming = false) {
    super.update(dt, distance);
    if (!this.step) {
      if (!this.panel.isConnected) return;
      this.dispose();
      playMode(this.hero, again => launch(this.hero, again),
        () => location.replace(location.pathname + '?jugar=seleccion'),
        { completed: true, resume: this.hero === 'cabral' && !!load('cabral') });
      return;
    }
    const { title, instruction } = this.prompt(touch.on, pad.on)!;
    const cue = incoming && (this.step === 'second' || this.step === 'charge') && !this.passed;
    const progress = this.progress;
    const heading = `${this.index + 1}/${this.steps.length} · ${title}` +
      (progress === undefined ? '' : ` · ${progress}%`);
    if (this.heading.textContent !== heading) this.heading.textContent = heading;
    const prompt = cue ? (touch.on ? '¡Ahora! Tocá los sables cruzados.' : '¡Ahora! Bloqueá con E.') : instruction;
    const message = this.passed ? this.success : prompt;
    if (this.last === message) return;
    this.last = message;
    this.panel.classList.toggle('passed', this.passed);
    this.panel.classList.toggle('cue', cue);
    this.panel.classList.toggle('finale', this.passed && this.step === 'ultimate');
    const text = document.createElement('p');
    text.textContent = message;
    this.panel.replaceChildren(this.heading, text);
  }

  follow(view: View, actor: { x: number; y: number }) {
    if (!this.step) return;
    const height = this.hero === 'guemes' ? 112 : 98;
    view.overhead(this.panel, actor, height * UPRIGHT, 10);
  }

  pointToOrb(view: View, orb?: { x: number; y: number }) {
    if (!orb || this.step !== 'orb' || this.passed) {
      this.marker?.remove();
      this.marker = undefined;
      return;
    }
    if (!this.marker) {
      this.marker = document.createElement('div');
      this.marker.id = 'tutorial-orb';
      this.marker.setAttribute('aria-hidden', 'true');
      document.body.append(this.marker);
    }
    view.overhead(this.marker, orb, 35 * UPRIGHT, 12);
  }

  dispose() { this.marker?.remove(); this.panel.remove(); }
}
