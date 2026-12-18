// Keep the light array stable as spells turn on and off, so no shader needs
// recompiling. The condition is uniform across the draw, including shadow taps.
export function skipDarkLights(chunk: string): string {
  return chunk.replace(/(pointLight = pointLights\[ i \];)([\s\S]*?RE_Direct\( directLight,[^;]+;)/, `$1
    if (pointLight.color != vec3(0.0)) {
      $2
    }`);
}
