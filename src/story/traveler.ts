import type { Blessing } from '../machi/blessings';

const lines = {
  wekufe: [
    'Hay cosas en este bosque que nunca debieron despertar.',
    'Si escuchás que te llaman por tu nombre… seguí caminando.',
    'La plaga no empezó con los enfermos, Inti.',
    'Hasta los árboles tienen miedo de lo que viene.',
    'No todo lo que tiene cuerpo está vivo.',
    'La Luna todavía confía en vos. Eso es buena señal.',
    'Los espíritus se alimentan de algo más que carne.',
    'Hace días que no escucho cantar a los pájaros.',
    'Si volvés a verme, espero que sigas siendo vos.',
    'No le tengas miedo a la oscuridad. Tené miedo de lo que aprendió a vivir en ella.',
  ],
  roca: [
    'Los hombres de uniforme también le temen a la muerte.',
    'Dicen que traen la civilización. Yo solo vi casas ardiendo.',
    'La pólvora hace mucho ruido para lo poco que entiende del bosque.',
    'He visto hombres vender su alma por un pedazo de tierra.',
    'No todos los que marchan quieren estar ahí.',
    'Sus caballos sienten lo que sus jinetes ignoran.',
    'El hierro se oxida. La tierra recuerda.',
    'Tantos hombres armados… y le tienen miedo a una sola mujer.',
    'Guardá fuerzas, Inti. Todavía quedan muchas botas por delante.',
    'Cuando termine todo esto, quizás vuelvan a crecer flores acá.',
  ],
};

export class Traveler {
  private remaining: string[] = [];

  farewell(path: keyof typeof lines, item: Blessing, random = Math.random) {
    const lunar = item === 'lunar';
    if (!this.remaining.length) this.remaining = [...lines[path]];
    const words = lunar ? 'Ah… Así que la Luna también te eligió a vos.'
      : this.remaining.splice(Math.floor(random() * this.remaining.length), 1)[0];
    return { lunar, text: `«${words}»`, duration: Math.max(4, words.length / 14) };
  }
}
