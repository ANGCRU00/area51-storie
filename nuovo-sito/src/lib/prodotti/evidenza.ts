/* Il prodotto "in evidenza" della home (sotto il disco volante). Lo sceglie il gestore; se non l'ha scelto, o se il
   prodotto scelto non è più sul sito, lo sceglie il sito: l'ultimo arrivato in negozio con la copertina, altrimenti la
   prossima uscita da prenotare, altrimenti l'ultima uscita. Mai titoli per adulti. */
import { eq } from 'drizzle-orm';
import { db, impostazioni } from '../../db';
import { conGenereEEta, leggiSchedeSerie } from './genere-eta';
import { prodottoPerCodice } from './scheda';
import type { Prodotto } from './tipi';

const CHIAVE = 'in_evidenza';

export type InEvidenza = { prodotto: Prodotto; sceltoDalGestore: boolean };

export async function codiceInEvidenza(): Promise<string | null> {
  const [riga] = await db().select().from(impostazioni).where(eq(impostazioni.chiave, CHIAVE)).limit(1);
  return riga?.valore ?? null;
}

/** Il prodotto scelto dal gestore, se è ancora visibile sul sito e non è per adulti. */
export async function prodottoSceltoDalGestore(): Promise<Prodotto | null> {
  const codice = await codiceInEvidenza();
  if (!codice) return null;
  const [prodotto, schede] = await Promise.all([prodottoPerCodice(codice), leggiSchedeSerie()]);
  if (!prodotto) return null;
  const conEta = conGenereEEta(prodotto, schede);
  return conEta.perAdulti ? null : conEta;
}

export type EsitoScelta = { ok: true; prodotto: Prodotto } | { ok: false; errore: string };

export async function scegliInEvidenza(codice: string): Promise<EsitoScelta> {
  const [prodotto, schede] = await Promise.all([prodottoPerCodice(codice), leggiSchedeSerie()]);
  if (!prodotto) return { ok: false, errore: 'Prodotto non trovato o non visibile sul sito.' };
  if (conGenereEEta(prodotto, schede).perAdulti)
    return { ok: false, errore: 'Un titolo per adulti non può andare in home.' };
  const adesso = new Date().toISOString().slice(0, 19) + 'Z';
  await db()
    .insert(impostazioni)
    .values({ chiave: CHIAVE, valore: prodotto.codice })
    .onConflictDoUpdate({
      target: impostazioni.chiave,
      set: { valore: prodotto.codice, aggiornataIl: adesso },
    });
  return { ok: true, prodotto };
}

export async function togliInEvidenza() {
  await db().delete(impostazioni).where(eq(impostazioni.chiave, CHIAVE));
}

/** Per la home: la scelta del gestore oppure una scelta automatica tra i prodotti già letti per la pagina
    (appena arrivati/usciti e prossime uscite, già senza titoli per adulti). */
export async function inEvidenzaPerLaHome(
  appena: Prodotto[],
  prossime: Prodotto[],
): Promise<InEvidenza | null> {
  const scelto = await prodottoSceltoDalGestore();
  if (scelto) return { prodotto: scelto, sceltoDalGestore: true };
  const automatico =
    appena.find((p) => p.tipo === 'magazzino' && p.copertina) ??
    prossime.find((p) => p.copertina) ??
    appena.find((p) => p.copertina);
  return automatico ? { prodotto: automatico, sceltoDalGestore: false } : null;
}
