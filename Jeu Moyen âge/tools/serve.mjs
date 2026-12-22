/** Serveur de développement : reconstruit le jeu à chaque chargement de page. */
import { createServer } from 'node:http';
import { build } from './build.mjs';

const port = Number(process.env.PORT ?? 4173);
createServer((req, res) => {
  if (req.url.split('?')[0] !== '/') { res.writeHead(404).end(); return; }
  try {
    const html = build(); // avant les en-têtes : une erreur doit pouvoir répondre 500
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(html);
  } catch (error) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end(String(error.stack));
  }
}).listen(port, '127.0.0.1', () => console.log(`Avant l'hiver : http://localhost:${port}`));
