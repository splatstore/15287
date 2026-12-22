import { SIZE, CELL_COUNT } from './config.js';

/** Géométrie du plateau. Une case est un entier 0..24 (ligne × 5 + colonne). */

export const rowOf = (cell) => Math.floor(cell / SIZE);
export const colOf = (cell) => cell % SIZE;
export const cellAt = (row, col) => row * SIZE + col;
export const ALL_CELLS = Array.from({ length: CELL_COUNT }, (_, i) => i);

// Tables précalculées : l'IA pose ces deux questions des millions de fois.
const DISTANCE = new Uint8Array(CELL_COUNT * CELL_COUNT);
const ADJOINING = new Uint8Array(CELL_COUNT * CELL_COUNT);
for (const a of ALL_CELLS) {
  for (const b of ALL_CELLS) {
    const dr = Math.abs(rowOf(a) - rowOf(b)), dc = Math.abs(colOf(a) - colOf(b));
    DISTANCE[a * CELL_COUNT + b] = Math.max(dr, dc);
    ADJOINING[a * CELL_COUNT + b] = dr + dc === 1 ? 1 : 0;
  }
}

export const distance = (a, b) => DISTANCE[a * CELL_COUNT + b];

/** Deux cases « accolées » partagent un côté (pas seulement un coin). */
export const isAdjoining = (a, b) => ADJOINING[a * CELL_COUNT + b] === 1;

/** Les cases « voisines » : jusqu'à huit, diagonales comprises. */
export const NEIGHBORS = ALL_CELLS.map((c) => ALL_CELLS.filter((d) => distance(c, d) === 1));

const ZONE = ALL_CELLS.map((c) => {
  const r = rowOf(c), k = colOf(c), last = SIZE - 1, mid = last / 2;
  const onRow = r === 0 || r === last, onCol = k === 0 || k === last;
  if (onRow && onCol) return 'corner';
  if (onRow || onCol) return 'edge';
  return r === mid && k === mid ? 'center' : 'inner';
});
export const zoneOf = (cell) => ZONE[cell];

/** Les cinq cases d'une ligne ('row') ou d'une colonne ('col'). */
export const lineCells = (line, index) => ALL_CELLS.filter((c) => (line === 'row' ? rowOf(c) : colOf(c)) === index);

/** Coordonnée lisible : A1 en haut à gauche, E5 en bas à droite. */
export const cellName = (cell) => 'ABCDE'[colOf(cell)] + (rowOf(cell) + 1);
