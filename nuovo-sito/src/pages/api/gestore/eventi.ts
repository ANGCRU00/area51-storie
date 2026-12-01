/* /api/gestore/eventi. Chi può usarla: SOLO il gestore (soloGestore).
   GET ?filtro=prossimi|passati|tutti: gli eventi con i posti occupati. GET ?iscritti=<id>: gli iscritti di un evento.
   POST {...campi}: crea. PATCH {id, ...campi}: modifica. DELETE {id}: elimina (anche le iscrizioni). */
import type { APIRoute } from 'astro';
import { errore, json, leggiJson, testo } from '../../../lib/api';
import {
  creaEvento,
  datiEventoValidi,
  eliminaEvento,
  eventiPerIlGestore,
  FILTRI_EVENTI,
  iscrittiDi,
  modificaEvento,
  type FiltroEventi,
} from '../../../lib/gestore/eventi';
import { soloGestore } from '../../../lib/permessi';

export const prerender = false;

export const GET: APIRoute = async (contesto) => {
  const gestore = await soloGestore(contesto);
  if (gestore instanceof Response) return gestore;
  const parametri = contesto.url.searchParams;
  const evento = testo(parametri.get('iscritti'), 60);
  if (evento) return json({ ok: true, iscritti: await iscrittiDi(evento) });
  const richiesto = parametri.get('filtro') ?? 'prossimi';
  const filtro = (FILTRI_EVENTI as readonly string[]).includes(richiesto)
    ? (richiesto as FiltroEventi)
    : 'prossimi';
  return json({ ok: true, eventi: await eventiPerIlGestore(filtro) });
};

export const POST: APIRoute = async (contesto) => {
  const gestore = await soloGestore(contesto);
  if (gestore instanceof Response) return gestore;
  const dati = await leggiJson(contesto.request);
  if (!dati) return errore('Richiesta non valida.');
  const valido = datiEventoValidi(dati);
  if (!valido.ok) return errore(valido.errore);
  return json({ ok: true, evento: await creaEvento(valido.dati) }, 201);
};

export const PATCH: APIRoute = async (contesto) => {
  const gestore = await soloGestore(contesto);
  if (gestore instanceof Response) return gestore;
  const dati = await leggiJson(contesto.request);
  const id = testo(dati?.id, 60);
  if (!dati || !id) return errore('Evento non valido.');
  const valido = datiEventoValidi(dati);
  if (!valido.ok) return errore(valido.errore);
  const aggiornato = await modificaEvento(id, valido.dati);
  if (!aggiornato) return errore('Evento non trovato.', 404);
  return json({ ok: true, evento: aggiornato });
};

export const DELETE: APIRoute = async (contesto) => {
  const gestore = await soloGestore(contesto);
  if (gestore instanceof Response) return gestore;
  const dati = await leggiJson(contesto.request);
  const id = testo(dati?.id, 60);
  if (!id) return errore('Evento non valido.');
  if (!(await eliminaEvento(id))) return errore('Evento non trovato.', 404);
  return json({ ok: true });
};
