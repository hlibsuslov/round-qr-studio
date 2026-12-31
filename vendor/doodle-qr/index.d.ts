import type { ArtGeometry } from './art';

/** A Doodle page that is still being improved. Opaque outside the engine. */
export interface DoodleDraft {
  best: { score: number };
}
export interface IconDraft {
  score: number;
}
export interface Random {
  next(): number;
  between(low: number, high: number): number;
  pick<T>(list: readonly T[]): T;
  shuffle<T>(list: readonly T[]): T[];
}

export function begin(options: {
  text: string;
  message: string;
  version: number;
  seed: number;
}): DoodleDraft | null;
export function improve(draft: DoodleDraft, heat?: number): void;
export function finish(draft: DoodleDraft): ArtGeometry;

export function versionFor(text: string): number | null;
export function fitMessage(
  message: string,
  version: number,
): { kept: string; lines: { text: string; scale: number }[] };
export function draft(
  text: string,
  message: string,
  seed: number,
): IconDraft | null;
export function complete(draft: IconDraft): ArtGeometry;

export function sizesFor(text: string, message: string): number[];
export function encode(text: string, version?: number): number[];
export function fits(text: string, version: number): boolean;
export function forget(): void;
export function settled(
  text: string,
  version: number,
  mask: number,
): { size: number; known: (number | null)[][] };
export function solve(options: {
  text: string;
  version: number;
  target: number[][];
  weight: number[][];
  spend?: number;
  worth?: number;
  mask?: number;
  passes?: number;
  heat?: number;
  rand?: () => number;
}): { matrix: number[][]; mask: number; cost: number; freeBits: number };
export const VERSIONS: Record<
  number,
  { blocks: number[]; ec: number; t: number; data: number; total: number }
>;
export function rng(seed: number): Random;
