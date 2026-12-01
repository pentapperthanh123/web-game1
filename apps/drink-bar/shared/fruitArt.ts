import type { FruitGarnishType } from './types';

/**
 * Data-driven fruit art for fruits that do not have a hand-drawn sprite: every renderer (cup rim garnish,
 * chibi fruit piece in the hand / fridge / juicer, menu thumbnail, syrup label) draws them from this spec,
 * so a new fruit only needs an entry here.
 */
export type FruitArtShape =
  /** Half wheel with skin rim, flesh and optional seeds (kiwi, apple, pineapple...). */
  | 'slice'
  /** Whole cut face: round skin with a flesh disc and seeds (custard apple, sapodilla). */
  | 'wheel'
  /** A single leaf (mint). */
  | 'leaf'
  /** Little cluster of berries (mulberry). */
  | 'cluster';

export interface FruitArtSpec {
  shape: FruitArtShape;
  /** Skin / rind / outer color. */
  skin: string;
  /** Flesh / inner color. */
  flesh: string;
  /** Seed dots; omitted = no seeds. */
  seed?: string;
}

export const FRUIT_ART: Readonly<Partial<Record<FruitGarnishType, FruitArtSpec>>> = {
  custard_apple: { shape: 'wheel', skin: '#9CC97A', flesh: '#FFF8EC', seed: '#3B2820' },
  sapodilla: { shape: 'wheel', skin: '#A9774E', flesh: '#E0AE78', seed: '#3B2820' },
  kiwi: { shape: 'slice', skin: '#8A6B3E', flesh: '#9ACD5A', seed: '#3B2820' },
  coconut: { shape: 'slice', skin: '#8B5A3C', flesh: '#FFFDF6' },
  pineapple: { shape: 'slice', skin: '#E0A21E', flesh: '#FFE066' },
  apple: { shape: 'slice', skin: '#E0524F', flesh: '#FFF4D8', seed: '#6B3A22' },
  carrot: { shape: 'slice', skin: '#E8701F', flesh: '#FFA04A' },
  mint: { shape: 'leaf', skin: '#3FA877', flesh: '#8FDCB5' },
  mulberry: { shape: 'cluster', skin: '#5E1A3E', flesh: '#A23A6E' },
};

export function getFruitArt(fruitType: FruitGarnishType): FruitArtSpec | null {
  return FRUIT_ART[fruitType] ?? null;
}

/** Seed dot offsets (unit circle, y up = negative) shared by the canvas and SVG renderers. */
export const FRUIT_ART_SEEDS: readonly (readonly [number, number])[] = [
  [-0.42, -0.38],
  [0.4, -0.34],
  [0, -0.66],
  [-0.2, 0.18],
  [0.26, 0.22],
];
