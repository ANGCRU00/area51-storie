/* /api/gestore/magazzino. Chi può usarla: SOLO il gestore (soloGestore).
   GET ?filtro=in-negozio|esauriti|nascosti|tutti&cerca=&pagina=: elenco e riepilogo. GET ?id=: scheda di un articolo
   (con prenotazioni in attesa e ultimi movimenti).
   POST {codice, azione: carico|inventario|vendita|cerca, aMano?}: una scansione della pistola.
   PATCH {id, copie} corregge le copie; {id, annulla: true} annulla l'ultimo movimento;
   {id, visibile} mostra o toglie dal sito; {id, titolo, prezzo, categoria} corregge i dati.
   DELETE {id}: elimina un articolo senza copie. */
import type { APIRoute } from 'astro';
import { errore, json, leggiJson, testo } from '../../../lib/api';
import {
  annullaUltimo,
  articoloPerId,
  AZIONI_SCANSIONE,
  codiceLetto,
  COPIE_MASSIME,
  datiAManoValidi,
  eliminaArticolo,
  elencoMagazzino,
  FILTRI_MAGAZZINO,
  modificaArticolo,
  muovi,
  riepilogoMagazzino,
  scansiona,
  schedaArticolo,
  type Azione,
  type FiltroMagazzino,
} from '../../../lib/gestore/magazzino';
import { soloGestore } from '../../../lib/permessi';
import { CATEGORIE, type Categoria } from '../../../lib/prodotti';

export const prerender = false;

export const GET: APIRoute = async (contesto) => {
  const gestore = await soloGestore(contesto);
  if (gestore instanceof Response) return gestore;
  const parametri = contesto.url.searchParams;
  const id = testo(parametri.get('id'), 60);
  if (id) {
    const articolo = await articoloPerId(id);
    if (!articolo) return errore('Articolo non trovato.', 404);
    return json({ ok: true, ...(await schedaArticolo(articolo)) });
  }
  const richiesto = parametri.get('filtro') ?? 'in-negozio';
  const filtro = (FILTRI_MAGAZZINO as readonly string[]).includes(richiesto)
    ? (richiesto as FiltroMagazzino)
    : 'in-negozio';
  const pagina = Math.max(1, Math.min(1000, Number(parametri.get('pagina')) || 1));
  const [elenco, riepilogo] = await Promise.all([
    elencoMagazzino(filtro, testo(parametri.get('cerca'), 80), pagina),
    riepilogoMagazzino(),
  ]);
  return json({ ok: true, ...elenco, riepilogo });
};

export const POST: APIRoute = async (contesto) => {
  const gestore = await soloGestore(contesto);
  if (gestore instanceof Response) return gestore;
  const dati = await leggiJson(contesto.request);
  if (!dati) return errore('Richiesta non valida.');
  const letto = codiceLetto(dati.codice);
  if (!letto.ok) return errore(letto.errore);
  const azione = testo(dati.azione, 20);
  if (!(AZIONI_SCANSIONE as readonly string[]).includes(azione)) return errore('Azione non valida.');
  let aMano = null;
  if (dati.aMano !== undefined) {
    const valido = datiAManoValidi(dati.aMano);
    if (!valido.ok) return errore(valido.errore);
    aMano = valido.dati;
  }
  const esito = await scansiona(letto.codice, azione as Azione, aMano);
  if (!esito.ok) return json(esito, esito.stato);
  return json({ ...esito, ...(await schedaArticolo(esito.articolo)) });
};

export const PATCH: APIRoute = async (contesto) => {
  const gestore = await soloGestore(contesto);
  if (gestore instanceof Response) return gestore;
  const dati = await leggiJson(contesto.request);
  const id = testo(dati?.id, 60);
  if (!dati || !id) return errore('Articolo non valido.');
  const articolo = await articoloPerId(id);
  if (!articolo) return errore('Articolo non trovato.', 404);

  if (dati.annulla === true || dati.copie !== undefined) {
    const copie = Number(dati.copie);
    if (dati.annulla !== true && (!Number.isInteger(copie) || copie < 0 || copie > COPIE_MASSIME))
      return errore('Numero di copie non valido.');
    const esito = dati.annulla === true ? await annullaUltimo(id) : await muovi(articolo, 'rettifica', copie);
    if (!esito.ok) return errore(esito.errore, esito.stato);
    return json({ ok: true, ...(await schedaArticolo(esito.articolo)) });
  }

  const campi: Parameters<typeof modificaArticolo>[1] = {};
  if (typeof dati.visibile === 'boolean') campi.visibile = dati.visibile;
  if (dati.titolo !== undefined) {
    const valido = datiAManoValidi({ titolo: dati.titolo, prezzo: dati.prezzo });
    if (!valido.ok) return errore(valido.errore);
    campi.titolo = valido.dati.titolo;
    campi.prezzoListino = valido.dati.prezzo;
  }
  if (dati.categoria !== undefined) {
    if (dati.categoria !== null && !(CATEGORIE as readonly unknown[]).includes(dati.categoria))
      return errore('Categoria non valida.');
    campi.categoria = dati.categoria as Categoria | null;
  }
  if (!Object.keys(campi).length) return errore('Niente da cambiare.');
  const aggiornato = await modificaArticolo(id, campi);
  if (!aggiornato) return errore('Articolo non trovato.', 404);
  return json({ ok: true, ...(await schedaArticolo(aggiornato)) });
};

export const DELETE: APIRoute = async (contesto) => {
  const gestore = await soloGestore(contesto);
  if (gestore instanceof Response) return gestore;
  const dati = await leggiJson(contesto.request);
  const id = testo(dati?.id, 60);
  if (!id) return errore('Articolo non valido.');
  if (!(await eliminaArticolo(id)))
    return errore('Si elimina solo un articolo con 0 copie: prima metti le copie a 0.', 409);
  return json({ ok: true });
};
