import type { Vector2 } from 'three';

// The shader stores the cells of [origin,origin+size) in slot order, modulo size.
// Removing both edges of that interval leaves one circular gap. If it wraps,
// reducing the instance count already removes the part at the end of the ring.
// Reusing the original slots preserves the order of overlapping blades.
export function trimRing(gap: Vector2, size: number, origin: number, low: number, high: number): number {
  const skip = low + high;
  const first = ((origin - high) % size + size) % size;
  if (first + skip > size) gap.set(0, first + skip - size);
  else gap.set(first, skip);
  return size - skip;
}
