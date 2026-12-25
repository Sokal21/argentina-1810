// Whole points keep the ready threshold exact across mixed gains and losses.
const PERFECT_WINDOW = .24;

export class Temple {
  private points = 0;

  constructor(private readonly gainScale = 1) {}

  get share() { return this.points / 100; }
  get ready() { return this.points === 100; }

  private add(delta: number) {
    this.points = Math.max(0, Math.min(100, this.points + (delta > 0 ? delta * this.gainScale : delta)));
  }

  // Called only for the first contact of each guard.
  block(age: number) {
    const perfect = age <= PERFECT_WINDOW;
    if (perfect) this.add(25);
    return perfect;
  }

  boleo(hit: boolean) { this.add(hit ? 15 : -10); }
  hit() { this.add(-15); }
  reset() { this.points = 0; }
}
