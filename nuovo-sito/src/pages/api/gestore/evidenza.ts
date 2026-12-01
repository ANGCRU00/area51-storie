/* /api/gestore/evidenza. Chi può usarla: SOLO il gestore (soloGestore).
   GET: il prodotto in evidenza nella home adesso (scelto dal gestore o dal sito).
   POST {codice}: lo sceglie il gestore. DELETE: torna alla scelta automatica. */
import type { APIRoute } from 'astro';
import { errore, json, leggiJson, testo } from '../../../lib/api';
import { soloGestore } from '../../../lib/permessi';
import {
  inEvidenzaPerLaHome,
  perLaHome,
  scegliInEvidenza,
  togliInEvidenza,
  type Prodotto,
} from '../../../lib/prodotti';

export const prerender = false;

const breve = (p: Prodotto) => ({
  codice: p.codice,
  titolo: p.titolo,
  copertina: p.copertina,
  disponibilita: p.disponibilita,
});

async function attuale() {
  const { appena, prossime } = await perLaHome();
  const evidenza = await inEvidenzaPerLaHome(appena, prossime);
  return evidenza
    ? { prodotto: breve(evidenza.prodotto), sceltoDalGestore: evidenza.sceltoDalGestore }
    : { prodotto: null, sceltoDalGestore: false };
}

export const GET: APIRoute = async (contesto) => {
  const gestore = await soloGestore(contesto);
  if (gestore instanceof Response) return gestore;
  return json({ ok: true, ...(await attuale()) });
};

export const POST: APIRoute = async (contesto) => {
  const gestore = await soloGestore(contesto);
  if (gestore instanceof Response) return gestore;
  const dati = await leggiJson(contesto.request);
  const codice = testo(dati?.codice, 60);
  if (!codice) return errore('Prodotto non valido.');
  const esito = await scegliInEvidenza(codice);
  if (!esito.ok) return errore(esito.errore, 404);
  return json({ ok: true, ...(await attuale()) });
};

export const DELETE: APIRoute = async (contesto) => {
  const gestore = await soloGestore(contesto);
  if (gestore instanceof Response) return gestore;
  await togliInEvidenza();
  return json({ ok: true, ...(await attuale()) });
};
