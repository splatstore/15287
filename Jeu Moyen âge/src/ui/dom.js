export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Les noms de joueurs sont saisis librement : toujours échappés avant d'entrer dans le HTML. */
export const esc = (text) => String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const SVG = 'http://www.w3.org/2000/svg';
export function svgNode(markup, className = '') {
  const g = document.createElementNS(SVG, 'g');
  if (className) g.setAttribute('class', className);
  g.innerHTML = markup;
  return g;
}

export const wait = (ms) => new Promise((done) => setTimeout(done, ms));
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Stockage facultatif : absent ou bloqué, le jeu fonctionne sans. */
export const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sans importance */ } },
  remove(key) { try { localStorage.removeItem(key); } catch { /* sans importance */ } },
};
