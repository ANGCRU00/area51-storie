/* Area gestore: eventi e tornei (crea, modifica, pubblica, elimina) e l'elenco degli iscritti di ciascuno. */
import { and, asc, desc, eq, gte, lt } from 'drizzle-orm';
import { db, eventi, iscrizioni, LINEE_EVENTO, utenti } from '../../db';
import { postiOccupati } from '../eventi';
import { oggi } from '../prodotti';

export const FILTRI_EVENTI = ['prossimi', 'passati', 'tutti'] as const;
export type FiltroEventi = (typeof FILTRI_EVENTI)[number];

const occupati = postiOccupati;

export async function eventiPerIlGestore(filtro: FiltroEventi) {
  const quando =
    filtro === 'prossimi'
      ? gte(eventi.data, oggi())
      : filtro === 'passati'
        ? lt(eventi.data, oggi())
        : undefined;
  const righe = await db()
    .select({ evento: eventi, occupati })
    .from(eventi)
    .where(quando)
    .orderBy(filtro === 'passati' ? desc(eventi.data) : asc(eventi.data), asc(eventi.ora))
    .limit(200);
  return righe.map((r) => ({ ...r.evento, occupati: Number(r.occupati) }));
}

export type DatiEvento = {
  titolo: string;
  linea: (typeof LINEE_EVENTO)[number];
  gioco: string | null;
  tipo: string | null;
  data: string;
  ora: string;
  quota: number | null;
  posti: number | null;
  formato: string | null;
  premi: string | null;
  descrizione: string | null;
  pubblicato: boolean;
};

const testo = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const facoltativo = (v: unknown, max: number) => testo(v, max) || null;

function dataVera(v: string) {
  const d = new Date(v + 'T12:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Controlla i campi del modulo; restituisce i dati puliti o il primo errore da mostrare al gestore. */
export function datiEventoValidi(
  v: Record<string, unknown>,
): { ok: true; dati: DatiEvento } | { ok: false; errore: string } {
  const titolo = testo(v.titolo, 120);
  const linea = testo(v.linea, 10);
  const data = testo(v.data, 10);
  const ora = testo(v.ora, 5);
  if (titolo.length < 3) return { ok: false, errore: 'Scrivi il titolo (almeno 3 caratteri).' };
  if (!(LINEE_EVENTO as readonly string[]).includes(linea))
    return { ok: false, errore: 'Scegli il tipo di evento.' };
  if (!dataVera(data)) return { ok: false, errore: 'Data non valida.' };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(ora)) return { ok: false, errore: 'Ora non valida (es. 20:30).' };

  const quota = v.quota === null || v.quota === '' || v.quota === undefined ? null : Number(v.quota);
  if (quota !== null && (!Number.isFinite(quota) || quota < 0 || quota > 1000))
    return { ok: false, errore: 'Quota non valida (0 = gratis, vuota = da definire).' };
  const posti = v.posti === null || v.posti === '' || v.posti === undefined ? null : Number(v.posti);
  if (posti !== null && (!Number.isInteger(posti) || posti < 1 || posti > 500))
    return { ok: false, errore: 'Posti non validi (da 1 a 500, vuoto = senza limite).' };

  return {
    ok: true,
    dati: {
      titolo,
      linea: linea as DatiEvento['linea'],
      gioco: facoltativo(v.gioco, 60),
      tipo: facoltativo(v.tipo, 60),
      data,
      ora,
      quota: quota === null ? null : Math.round(quota * 100) / 100,
      posti,
      formato: facoltativo(v.formato, 120),
      premi: facoltativo(v.premi, 300),
      descrizione: facoltativo(v.descrizione, 1500),
      pubblicato: v.pubblicato === true,
    },
  };
}

const adesso = () => new Date().toISOString().slice(0, 19) + 'Z';

export async function creaEvento(dati: DatiEvento) {
  const [nuovo] = await db().insert(eventi).values(dati).returning();
  return nuovo;
}

export async function modificaEvento(id: string, dati: DatiEvento) {
  const [aggiornato] = await db()
    .update(eventi)
    .set({ ...dati, aggiornatoIl: adesso() })
    .where(eq(eventi.id, id))
    .returning();
  return aggiornato ?? null;
}

export async function eliminaEvento(id: string) {
  const tolti = await db().delete(eventi).where(eq(eventi.id, id)).returning({ id: eventi.id });
  return tolti.length > 0;
}

export async function iscrittiDi(eventoId: string) {
  return db()
    .select({
      id: iscrizioni.id,
      nome: utenti.name,
      email: utenti.email,
      telefono: utenti.telefono,
      creataIl: iscrizioni.creataIl,
    })
    .from(iscrizioni)
    .innerJoin(utenti, eq(utenti.id, iscrizioni.utenteId))
    .where(and(eq(iscrizioni.eventoId, eventoId), eq(iscrizioni.stato, 'iscritto')))
    .orderBy(asc(iscrizioni.creataIl));
}
