import type { Catalog } from '../data/types';

/**
 * The film stars that twinkle live. Budget is split evenly across regions (largest stars first) so every
 * part of the sky has some; all other stars live in the cached static layer.
 */
export function pickTwinklers(cat: Catalog, total = 300): Uint8Array {
  const out = new Uint8Array(cat.count);
  const regions = Math.max(1, cat.clusters.length);
  const perRegion = Math.ceil(total / regions);
  const byCluster: number[][] = Array.from({ length: regions }, () => []);
  for (let i = 0; i < cat.count; i++) byCluster[Math.min(cat.cluster[i], regions - 1)].push(i);
  let left = total;
  for (const list of byCluster) {
    list.sort((a, b) => cat.size[b] - cat.size[a] || a - b);
    for (const i of list.slice(0, Math.min(perRegion, left))) out[i] = 1;
    left -= Math.min(perRegion, list.length, left);
    if (left <= 0) break;
  }
  return out;
}

/** Stable per-film twinkle phase in [0, 2π). */
export const twinklePhase = (tmdbId: number) => ((tmdbId * 2654435761) % 6283) / 1000;
