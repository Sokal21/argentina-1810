import { describe, expect, it } from 'vitest';
import { Story, type Quest } from '../src/story/story';
import { RULES, VADO } from '../src/story/vado';

const quests: Quest[] = [
  { id: 'a', name: 'A', opens: ['empieza'], steps: [{ says: 'ir', when: ['en:x'] }, { says: 'hablar', when: ['hablo:y'] }], leaves: ['sabe:algo'] },
  { id: 'b', name: 'B', opens: ['hecha:a', 'tiene:llave'], steps: [{ says: 'abrir', when: ['en:puerta'] }] },
];

describe('what has happened in a game', () => {
  it('opens a mission when any one of its doors does, and says so', () => {
    const story = new Story(quests);
    expect(story.current).toEqual([]);
    expect(story.tell('empieza').map(n => n.kind)).toEqual(['opened']);
    expect(story.current.map(c => c.step.says)).toEqual(['ir']);
  });

  it('does its steps in order, and what is done leaves what it leaves', () => {
    const story = new Story(quests);
    story.tell('empieza');
    // The second step's happening comes first: it waits its turn.
    expect(story.tell('hablo:y')).toEqual([]);
    expect(story.current[0].step.says).toBe('ir');
    // Then the first: both are settled at once, the mission is done, and the next opens.
    const news = story.tell('en:x');
    expect(news.map(n => `${n.kind}:${n.quest.id}`)).toEqual(['step:a', 'done:a', 'opened:b']);
    expect(story.isDone('a')).toBe(true);
    expect(story.knows('algo')).toBe(true);
    expect(story.current.map(c => c.quest.id)).toEqual(['b']);
  });

  it('has more than one door into a mission', () => {
    const story = new Story(quests);
    story.tell('tiene:llave');
    expect(story.isOpen('b')).toBe(true);
    expect(story.isOpen('a')).toBe(false);
    expect(story.holds('llave')).toBe(true);
  });

  it('lets nothing happen twice', () => {
    const story = new Story(quests);
    story.tell('empieza');
    expect(story.tell('empieza')).toEqual([]);
    expect(story.happened).toEqual(['empieza']);
  });

  it('tells whoever is listening', () => {
    const story = new Story(quests), heard: string[] = [];
    story.listen(news => heard.push(...news.map(n => n.kind)));
    story.tell('empieza'); story.tell('nada');
    expect(heard).toEqual(['opened']);
  });
});

describe('the hook of El vado de las Vizcachas', () => {
  const play = (...happenings: string[]) => {
    const story = new Story(VADO);
    for (const h of happenings) story.tell(h);
    return story;
  };

  it('begins with the inn, and nothing else', () => {
    const story = play('empieza');
    expect(story.current.map(c => c.step.says)).toEqual(['Llegá a la posada.']);
  });

  it('is done as the document says: the inn, the word given, the battlefield, the poncho, the path', () => {
    const story = play('empieza', 'en:La posada');
    expect(story.current[0].step.says).toBe('Hablá con don Braulio.');
    story.tell('hablo:braulio');
    expect(story.isDone('posada')).toBe(true);
    // Talking to him is not taking it on.
    expect(story.isOpen('hijo')).toBe(false);
    story.tell('acepto:hijo');
    expect(story.current.map(c => c.quest.id)).toEqual(['hijo']);
    story.tell('zona:B');
    expect(story.current[0].step.says).toContain('poncho');
    story.tell('tiene:poncho');
    expect(story.current[0].step.says).toContain('rastro');
    story.tell('zona:S');
    expect(story.isDone('hijo')).toBe(true);
    expect(story.knows('rastro')).toBe(true);
  });

  it('can be come upon without don Braulio: the poncho is a door of its own', () => {
    // He was shut out of the inn, walked to the battlefield all the same and found it.
    const story = play('empieza', 'en:La posada', 'hablo:braulio', 'cerro:braulio', 'zona:B', 'tiene:poncho');
    expect(story.isOpen('hijo')).toBe(true);
    expect(story.current[0].step.says).toContain('rastro');
    story.tell('zona:S');
    expect(story.isDone('hijo')).toBe(true);
  });

  it('does not count the path walked before the poncho was found: coming to a place is not kept', () => {
    const story = play('empieza', 'acepto:hijo', 'zona:B', 'zona:S');
    story.tell('tiene:poncho');
    expect(story.isDone('hijo')).toBe(false);
    expect(story.has('zona:S')).toBe(false);
    // He has to come to it now.
    story.tell('zona:S');
    expect(story.isDone('hijo')).toBe(true);
  });

  it('goes on to the chapel, and from there back with the news', () => {
    const story = play('empieza', 'en:La posada', 'hablo:braulio', 'acepto:hijo', 'zona:B', 'tiene:poncho', 'zona:S');
    expect(story.current.map(c => c.quest.id)).toEqual(['capilla']);
    // He was in the path when it opened: the first step is done by his being there, told again.
    story.tell('zona:S');
    expect(story.current[0].step.says).toContain('capilla');
    story.tell('zona:K'); story.tell('hablo:anselmo');
    expect(story.current[0].step.says).toContain('Tobías');
    story.tell('hablo:tobias');
    expect(story.isDone('capilla')).toBe(true);
    expect(story.knows('tobias')).toBe(true);
    // The village is somewhere he has been: he has to go back to it all the same.
    expect(story.current.map(c => c.step.says)).toEqual(['Volvé al pueblo.']);
    story.tell('zona:P');
    expect(story.current[0].step.says).toContain('don Braulio');
    story.tell('dijo:noticia');
    expect(story.isDone('noticia')).toBe(true);
  });

  it('lets the boy be found before anyone has spoken to the friar', () => {
    const story = play('empieza', 'tiene:poncho', 'zona:S', 'zona:K', 'hablo:tobias');
    expect(story.isDone('capilla')).toBe(true);
  });
});

describe('a step that waits on several things', () => {
  const quests: Quest[] = [{ id: 'f', name: 'F', opens: ['empieza'], steps: [{ says: 'las tres', all: ['a', 'b', 'c'] }, { says: 'después', when: ['d'] }] }];

  it('is done when all of them have happened, in whatever order, and says how many have', () => {
    const story = new Story(quests);
    story.tell('empieza'); story.tell('c');
    expect(story.count(story.current[0].step)).toBe(1);
    story.tell('a');
    expect(story.current[0].step.says).toBe('las tres');
    story.tell('b');
    expect(story.current[0].step.says).toBe('después');
  });
});

describe('the three fires', () => {
  it('are a mission of their own: wood first, then a fire on each rise in any order', () => {
    const story = new Story(VADO);
    story.tell('acepto:fogatas');
    expect(story.current.map(c => c.step.says)).toEqual(['Juntá leña y yesca junto a la capilla.']);
    story.tell('tiene:lena'); story.tell('armada:medio'); story.tell('armada:oeste');
    expect(story.isDone('fogatas')).toBe(false);
    story.tell('armada:este');
    expect(story.isDone('fogatas')).toBe(true);
  });
});

describe('the two that are settled by talking', () => {
  it('shelters Mateo: hear all he knows, then tell the innkeeper no', () => {
    const story = new Story(VADO);
    story.tell('acepto:amparar'); story.tell('sabe:capitan');
    expect(story.current[0].step.says).toContain('Mateo');
    story.tell('sabe:columna');
    expect(story.current[0].step.says).toContain('don Braulio');
    story.tell('dijo:no');
    expect(story.isDone('amparar')).toBe(true);
  });

  it('gives up the wounded: see where the carts go, then say so', () => {
    const story = new Story(VADO);
    story.tell('acepto:rehenes'); story.tell('sabe:carretas'); story.tell('dijo:carretas');
    expect(story.isDone('rehenes')).toBe(true);
  });
});

describe('the last way out', () => {
  it('is open to anyone, whoever they have fallen out with, and ends the story', () => {
    const story = new Story(VADO);
    for (const h of ['empieza', 'cerro:braulio', 'cerro:anselmo', 'cerro:mateo', 'cerro:tobias', 'planta:vado']) story.tell(h);
    expect(story.current.map(c => c.quest.id)).toContain('vado');
    story.tell('aguanto:vado');
    expect(story.isDone('vado')).toBe(true);
    expect(story.has('final:solo')).toBe(true);
  });
});

describe('nobody left to talk to', () => {
  it('opens the last way out by itself, and tells him to go to the ford, once all four have had enough of him', () => {
    const story = new Story(VADO, RULES);
    for (const h of ['empieza', 'cerro:braulio', 'cerro:anselmo', 'cerro:mateo']) story.tell(h);
    expect(story.isOpen('vado')).toBe(false);
    story.tell('cerro:tobias');
    expect(story.isOpen('vado')).toBe(true);
    expect(story.current.find(c => c.quest.id === 'vado')?.step.says).toContain('Queda el vado');
    story.tell('planta:vado'); story.tell('aguanto:vado');
    expect(story.has('final:solo')).toBe(true);
  });
});

describe('the three that are a thing brought somewhere', () => {
  for (const [id, steps] of Object.entries({
    entregar: ['lleva:mateo', 'entregado:mateo'],
    campana: ['bajada:campana', 'llego:campana'],
    escolta: ['lleva:carretas', 'llego:carretas'],
  })) {
    it(`${id}: taken on, led off, and arrived`, () => {
      const story = new Story(VADO);
      story.tell(`acepto:${id}`);
      expect(story.isOpen(id)).toBe(true);
      story.tell(steps[0]);
      expect(story.isDone(id)).toBe(false);
      story.tell(steps[1]);
      expect(story.isDone(id)).toBe(true);
    });
  }

  it('leaves the village its bullets when the bell reaches the forge', () => {
    const story = new Story(VADO);
    for (const h of ['acepto:campana', 'bajada:campana', 'llego:campana']) story.tell(h);
    expect(story.holds('balas')).toBe(true);
  });
});

describe('the two ends with others', () => {
  const play = (...happenings: string[]) => {
    const story = new Story(VADO, RULES);
    for (const h of happenings) story.tell(h);
    return story;
  };
  const done = (id: string, ...steps: string[]) => [`acepto:${id}`, ...steps];
  const entregar = done('entregar', 'lleva:mateo', 'entregado:mateo');
  const campana = done('campana', 'bajada:campana', 'llego:campana');
  const rehenes = done('rehenes', 'sabe:carretas', 'dijo:carretas');
  const amparar = done('amparar', 'sabe:columna', 'sabe:capitan', 'dijo:no');
  const fogatas = done('fogatas', 'tiene:lena', 'armada:este', 'armada:medio', 'armada:oeste');
  const escolta = done('escolta', 'lleva:carretas', 'llego:carretas');

  it("one of the village's three is not enough for its ambush; two are", () => {
    expect(play(...entregar).isOpen('emboscada')).toBe(false);
    const story = play(...entregar, ...rehenes);
    expect(story.isOpen('emboscada')).toBe(true);
    expect(story.has('entera:emboscada')).toBe(false);
    story.tell('planta:emboscada'); story.tell('aguanto:emboscada');
    expect(story.has('final:emboscada')).toBe(true);
  });

  it("two of the friars' three ready the rebato, and it ends only once all three fires are lit and held", () => {
    const story = play(...amparar, ...fogatas);
    expect(story.isOpen('rebato')).toBe(true);
    story.tell('prende:oeste'); story.tell('aguanto:oeste');
    story.tell('prende:medio'); story.tell('aguanto:medio');
    expect(story.has('final:rebato')).toBe(false);
    story.tell('prende:este'); story.tell('aguanto:este');
    expect(story.has('final:rebato')).toBe(true);
  });

  it('there is no rebato once the bell has come down, whatever else was done', () => {
    const story = play(...campana, ...amparar, ...escolta);
    expect(story.isOpen('rebato')).toBe(false);
  });

  it('mixing the two sides can leave neither ready: then there is only the ford, alone', () => {
    const story = play(...entregar, ...fogatas);
    expect(story.isOpen('emboscada')).toBe(false);
    expect(story.isOpen('rebato')).toBe(false);
    story.tell('planta:vado'); story.tell('aguanto:vado');
    expect(story.has('final:solo')).toBe(true);
  });
});

describe('trying missions out', () => {
  it('opens one by its first door, then does its steps one at a time, then has nothing left to do', () => {
    const story = new Story(VADO, RULES);
    const quest = VADO[0];
    expect(story.advance(quest.id)).toEqual([quest.opens[0]]);
    expect(story.isOpen(quest.id)).toBe(true);
    const told = story.finish(quest.id);
    expect(story.isDone(quest.id)).toBe(true);
    expect(told.length).toBeGreaterThan(0);
    expect(story.advance(quest.id)).toEqual([]);
  });

  it('can finish every mission of the ford, each from the start of the story', () => {
    for (const quest of VADO) {
      const story = new Story(VADO, RULES);
      story.finish(quest.id);
      expect(story.isDone(quest.id), quest.id).toBe(true);
    }
  });
});

describe('taking a story up again', () => {
  it('is where it was left, steps done by coming to a place included, and nobody is told', () => {
    const story = new Story(VADO, RULES);
    story.finish(VADO[0].id);
    story.finish(VADO[1].id);
    const later = new Story(VADO, RULES);
    let told = 0;
    later.listen(() => told++);
    later.restore(JSON.parse(JSON.stringify(story.happened)), JSON.parse(JSON.stringify(story.reached)));
    expect(later.isDone(VADO[0].id) && later.isDone(VADO[1].id)).toBe(true);
    expect(later.current.map(c => c.quest.id)).toEqual(story.current.map(c => c.quest.id));
    expect(told).toBe(0);
  });
});

it('shows progress in the notebook until all parts of the mission are done', () => {
  const story = new Story([{ id: 'a', name: 'Pistas', opens: ['inicio'], steps: [
    { says: 'Buscá las pistas.', all: ['una', 'otra'] },
  ] }]);
  story.tell('inicio');
  story.tell('una');
  expect(story.objectives).toEqual([{ name: 'Pistas', text: 'Buscá las pistas. (1 de 2)' }]);
  story.tell('otra');
  expect(story.objectives).toEqual([]);
});
