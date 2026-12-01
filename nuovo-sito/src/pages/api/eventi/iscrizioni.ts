/* /api/eventi/iscrizioni. Chi può usarla: SOLO clienti con account (soloCliente), e solo per sé.
   GET: gli id degli eventi a cui il cliente è iscritto (per i pulsanti della pagina /eventi).
   POST {evento}: iscrive. DELETE {evento}: annulla l'iscrizione (solo eventi non ancora passati). */
import type { APIRoute } from 'astro';
import { errore, json, leggiJson, testo } from '../../../lib/api';
import { annullaIscrizione, eventiDi, iscrivi } from '../../../lib/eventi';
import { soloCliente } from '../../../lib/permessi';

export const prerender = false;

export const GET: APIRoute = async (contesto) => {
  const cliente = await soloCliente(contesto);
  if (cliente instanceof Response) return cliente;
  const miei = await eventiDi(cliente.id);
  return json({ ok: true, eventi: miei.filter((e) => !e.passato).map((e) => e.id) });
};

export const POST: APIRoute = async (contesto) => {
  const cliente = await soloCliente(contesto);
  if (cliente instanceof Response) return cliente;
  const dati = await leggiJson(contesto.request);
  const evento = testo(dati?.evento, 60);
  if (!evento) return errore('Evento non valido.');
  const esito = await iscrivi(cliente, evento, contesto.url.origin);
  if (!esito.ok) return errore(esito.errore, esito.stato);
  return json({ ok: true }, 201);
};

export const DELETE: APIRoute = async (contesto) => {
  const cliente = await soloCliente(contesto);
  if (cliente instanceof Response) return cliente;
  const dati = await leggiJson(contesto.request);
  const evento = testo(dati?.evento, 60);
  if (!evento) return errore('Evento non valido.');
  if (!(await annullaIscrizione(cliente.id, evento)))
    return errore('Iscrizione non trovata, o evento già passato.', 404);
  return json({ ok: true });
};
