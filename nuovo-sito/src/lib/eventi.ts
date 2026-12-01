/* Eventi e tornei: quelli pubblicati e non ancora passati si vedono sul sito; i clienti con account si iscrivono
   (uno per cliente ed evento, solo se ci sono posti). I posti occupati si contano dalle iscrizioni attive. */
import { and, asc, count, desc, eq, gte, sql } from 'drizzle-orm';
import { db, eventi, iscrizioni, LINEE_EVENTO, type Evento } from '../db';
import type { UtenteConnesso } from './accesso';
import { avvisaNegozio, componiEmail, inviaEmail } from './email';
import { dataLunga, oggi } from './prodotti';

export type Linea = (typeof LINEE_EVENTO)[number];
export const NOME_LINEA: Record<Linea, string> = {
  carte: 'Carte in tavola',
  serate: 'Una sera, mille mondi',
  ruolo: 'Il party è qui',
};
export const DESCRIZIONE_LINEA: Record<Linea, string> = {
  carte: 'Tornei, draft e prerelease di Magic, Pokémon, Riftbound e altri giochi di carte',
  serate: 'Serate di giochi da tavolo',
  ruolo: 'Sessioni di gioco di ruolo',
};

export type EventoConPosti = Evento & { occupati: number };

/** Posti occupati di un evento, da usare dentro una select su "eventi". I nomi delle tabelle sono scritti per
    intero apposta: con le colonne di Drizzle la sotto-query confondeva "id" di eventi con quello di iscrizioni. */
export const postiOccupati = sql<number>`(SELECT count(*) FROM "iscrizioni" AS posto
  WHERE posto."evento_id" = "eventi"."id" AND posto."stato" = 'iscritto')`;
const occupati = postiOccupati;

export const postiRimasti = (e: EventoConPosti) =>
  e.posti == null ? null : Math.max(0, e.posti - e.occupati);

export async function prossimiEventi(linea?: Linea, limite = 60): Promise<EventoConPosti[]> {
  return db()
    .select({ evento: eventi, occupati })
    .from(eventi)
    .where(
      and(eq(eventi.pubblicato, true), gte(eventi.data, oggi()), linea ? eq(eventi.linea, linea) : undefined),
    )
    .orderBy(asc(eventi.data), asc(eventi.ora))
    .limit(limite)
    .then((righe) => righe.map((r) => ({ ...r.evento, occupati: Number(r.occupati) })));
}

async function eventoAperto(id: string) {
  const [riga] = await db()
    .select({ evento: eventi, occupati })
    .from(eventi)
    .where(and(eq(eventi.id, id), eq(eventi.pubblicato, true), gte(eventi.data, oggi())))
    .limit(1);
  return riga ? { ...riga.evento, occupati: Number(riga.occupati) } : null;
}

export type EsitoIscrizione = { ok: true } | { ok: false; errore: string; stato: number };

export async function iscrivi(
  utente: UtenteConnesso,
  eventoId: string,
  origine: string,
): Promise<EsitoIscrizione> {
  const evento = await eventoAperto(eventoId);
  if (!evento) return { ok: false, errore: 'Questo evento non è più aperto alle iscrizioni.', stato: 404 };

  const [gia] = await db()
    .select({ id: iscrizioni.id })
    .from(iscrizioni)
    .where(
      and(
        eq(iscrizioni.eventoId, eventoId),
        eq(iscrizioni.utenteId, utente.id),
        eq(iscrizioni.stato, 'iscritto'),
      ),
    )
    .limit(1);
  if (gia) return { ok: false, errore: 'Sei già iscritto a questo evento.', stato: 409 };
  if (postiRimasti(evento) === 0)
    return { ok: false, errore: 'I posti sono finiti: chiedi in negozio se si libera qualcosa.', stato: 409 };

  await db().insert(iscrizioni).values({ eventoId, utenteId: utente.id });

  const quando = `${dataLunga(evento.data)}, ore ${evento.ora}`;
  const { testo, html } = componiEmail(
    'Iscrizione confermata',
    [
      `Ciao ${utente.nome}, sei iscritto a ${evento.titolo}.`,
      `Quando: ${quando}.`,
      evento.quota ? `Quota: ${evento.quota.toFixed(2).replace('.', ',')} €, da pagare in negozio.` : '',
      'Se non puoi più venire, annulla dal tuo account così liberi il posto.',
    ].filter(Boolean),
    { testo: 'I miei eventi', indirizzo: origine + '/account#eventi' },
  );
  await inviaEmail({ a: utente.email, oggetto: 'Area 51 · iscrizione a ' + evento.titolo, testo, html });
  await avvisaNegozio(
    'Nuova iscrizione a un evento',
    [`${utente.nome} (${utente.email}) si è iscritto a ${evento.titolo} (${quando}).`],
    origine,
  );
  return { ok: true };
}

/** Il cliente annulla la propria iscrizione a un evento non ancora passato. */
export async function annullaIscrizione(utenteId: string, eventoId: string): Promise<boolean> {
  const evento = await eventoAperto(eventoId);
  if (!evento) return false;
  const annullate = await db()
    .update(iscrizioni)
    .set({ stato: 'annullato', aggiornataIl: new Date().toISOString().slice(0, 19) + 'Z' })
    .where(
      and(
        eq(iscrizioni.eventoId, eventoId),
        eq(iscrizioni.utenteId, utenteId),
        eq(iscrizioni.stato, 'iscritto'),
      ),
    )
    .returning({ id: iscrizioni.id });
  return annullate.length > 0;
}

/** Gli eventi a cui il cliente è iscritto (i prossimi per primi). */
export async function eventiDi(utenteId: string) {
  const righe = await db()
    .select({ evento: eventi, stato: iscrizioni.stato })
    .from(iscrizioni)
    .innerJoin(eventi, eq(eventi.id, iscrizioni.eventoId))
    .where(and(eq(iscrizioni.utenteId, utenteId), eq(iscrizioni.stato, 'iscritto')))
    .orderBy(desc(gte(eventi.data, oggi())), asc(eventi.data))
    .limit(50);
  const adesso = oggi();
  return righe.map((r) => ({ ...r.evento, passato: r.evento.data < adesso }));
}

export async function quanteIscrizioniDi(utenteId: string): Promise<number> {
  const [riga] = await db()
    .select({ n: count() })
    .from(iscrizioni)
    .innerJoin(eventi, eq(eventi.id, iscrizioni.eventoId))
    .where(
      and(eq(iscrizioni.utenteId, utenteId), eq(iscrizioni.stato, 'iscritto'), gte(eventi.data, oggi())),
    );
  return riga?.n ?? 0;
}

/* ---------- presentazione ---------- */

const GIORNI = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
const MESI = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];

/** "2026-12-04" → { giorno: 'Ven', numero: 4, mese: 'Dic' } (riquadro della data nelle schede). */
export function partiData(data: string) {
  const d = new Date(data + 'T12:00:00Z');
  return { giorno: GIORNI[d.getUTCDay()], numero: d.getUTCDate(), mese: MESI[d.getUTCMonth()] };
}

export const testoQuota = (quota: number | null) =>
  quota == null
    ? 'Quota da definire'
    : quota === 0
      ? 'Gratis'
      : 'Quota ' + quota.toFixed(2).replace('.', ',') + ' €';

export const etichettaEvento = (e: Pick<Evento, 'gioco' | 'tipo' | 'linea'>) =>
  [e.gioco, e.tipo].filter(Boolean).join(' · ') || NOME_LINEA[e.linea];
