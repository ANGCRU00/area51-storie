/* Per ogni pagina e interfaccia scritta sul momento legge la sessione e mette l'utente connesso in Astro.locals.utente.
   Il "middleware" è codice che Astro esegue prima di ogni richiesta: qui si guarda il cookie della sessione e si
   scopre chi è connesso, così pagine e interfacce lo trovano già pronto in `locals.utente` (null = nessuno). */
import { defineMiddleware } from 'astro:middleware';
import { utenteDellaRichiesta } from './lib/accesso';

export const onRequest = defineMiddleware(async (contesto, prosegui) => {
  contesto.locals.utente = null;
  // le pagine già scritte alla costruzione non hanno un visitatore; le richieste di Better Auth fanno da sé
  if (!contesto.isPrerendered && !contesto.url.pathname.startsWith('/api/accesso')) {
    contesto.locals.utente = await utenteDellaRichiesta(contesto.request.headers);
  }
  // "prosegui" passa la richiesta alla pagina o all'interfaccia vera e propria
  return prosegui();
});
