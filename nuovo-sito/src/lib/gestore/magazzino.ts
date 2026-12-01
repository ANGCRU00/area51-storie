/* Area gestore: magazzino del negozio. Il gestore scansiona un codice con la pistola (o lo scrive) e sceglie cosa
   succede: carico (merce arrivata), inventario (merce già a scaffale), vendita (una copia in meno), solo cerca.
   Un codice sconosciuto si cerca tra le uscite, poi su Starshop (Worker privato), altrimenti si scrive a mano.
   Ogni cambio di copie lascia un movimento, così l'ultimo si può annullare. */
import { and, asc, count, desc, eq, gt, inArray, like, or, sql, type SQL } from 'drizzle-orm';
import { env } from 'cloudflare:workers';
import {
  articoli,
  db,
  movimenti,
  prenotazioni,
  TIPI_MOVIMENTO,
  uscite,
  utenti,
  type Articolo,
} from '../../db';
import { categoriaDaStarshop, CATEGORIE, oggi, type Categoria } from '../prodotti';

export type Azione = (typeof TIPI_MOVIMENTO)[number] | 'cerca';
export const AZIONI_SCANSIONE = ['carico', 'inventario', 'vendita', 'cerca'] as const;
export const FILTRI_MAGAZZINO = ['in-negozio', 'esauriti', 'nascosti', 'tutti'] as const;
export type FiltroMagazzino = (typeof FILTRI_MAGAZZINO)[number];
export const COPIE_MASSIME = 9999;

type Stato = Articolo['stato'];
const adesso = () => new Date().toISOString().slice(0, 19) + 'Z';

/* ---------- Codici ---------- */

const cifre = (s: string) => [...s].map(Number);

function eanCorretto(codice: string) {
  const c = cifre(codice);
  const controllo = c.pop()!;
  const somma = c.reverse().reduce((tot, n, i) => tot + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (somma % 10)) % 10 === controllo;
}

function isbn10Corretto(codice: string) {
  const somma = [...codice].reduce((tot, ch, i) => tot + (ch === 'X' ? 10 : Number(ch)) * (10 - i), 0);
  return somma % 11 === 0;
}

/** Codice pulito, oppure un errore se è un codice a barre letto male (cifra di controllo sbagliata). */
export function codiceLetto(grezzo: unknown): { ok: true; codice: string } | { ok: false; errore: string } {
  const codice = String(grezzo ?? '')
    .replace(/[\s-]/g, '')
    .toUpperCase();
  if (!/^[A-Z0-9._]{3,40}$/.test(codice)) return { ok: false, errore: 'Codice non valido.' };
  if (/^([0-9]{8}|[0-9]{12}|[0-9]{13})$/.test(codice) && !eanCorretto(codice))
    return { ok: false, errore: 'Codice a barre letto male (cifra di controllo sbagliata): riprova.' };
  if (/^[0-9]{9}[0-9X]$/.test(codice) && !isbn10Corretto(codice))
    return { ok: false, errore: 'ISBN letto male (cifra di controllo sbagliata): riprova.' };
  return { ok: true, codice };
}

/* ---------- Ricerca ---------- */

const stessoCodice = (codice: string) =>
  or(
    eq(articoli.ean, codice),
    eq(articoli.codiceStarshop, codice),
    sql`exists (select 1 from json_each(${articoli.eanAlt}) where json_each.value = ${codice})`,
  );

export async function articoloPerCodice(codice: string) {
  const [trovato] = await db().select().from(articoli).where(stessoCodice(codice)).limit(1);
  return trovato ?? null;
}

export async function articoloPerId(id: string) {
  const [trovato] = await db().select().from(articoli).where(eq(articoli.id, id)).limit(1);
  return trovato ?? null;
}

type NuovoArticolo = typeof articoli.$inferInsert;

async function datiDalleUscite(codice: string): Promise<NuovoArticolo | null> {
  const [u] = await db()
    .select()
    .from(uscite)
    .where(or(eq(uscite.ean, codice), eq(uscite.riferimentoEsterno, codice)))
    .limit(1);
  if (!u) return null;
  const numero = Number(u.numero);
  return {
    codiceStarshop: u.riferimentoEsterno ?? 'MAN-' + (u.ean ?? codice),
    ean: u.ean,
    titolo: u.titolo,
    autore: u.autore,
    editore: u.editore,
    codicePadre: u.codicePadre,
    numero: Number.isInteger(numero) && numero > 0 ? numero : null,
    prezzoListino: u.prezzo,
    lingua: u.lingua,
    pagine: u.pagine,
    dataUscita: u.dataUscita,
    categoria: u.categoria,
    copertina: u.copertina || null,
    fonte: u.fonte,
  };
}

type EsitoStarshop = { dati: NuovoArticolo | null; avviso?: string };

async function datiDaStarshop(codice: string): Promise<EsitoStarshop> {
  if (!env.STARSHOP) return { dati: null, avviso: 'Starshop non è collegato.' };
  try {
    const risposta = await env.STARSHOP.fetch(
      'https://area51-starshop/articolo?codice=' + encodeURIComponent(codice),
      { signal: AbortSignal.timeout(25_000) },
    );
    const corpo = (await risposta.json().catch(() => null)) as {
      articolo?: NuovoArticolo;
      errore?: string;
    } | null;
    if (!corpo) return { dati: null, avviso: 'Starshop non raggiungibile in questo momento.' };
    if (risposta.status === 404) return { dati: null };
    if (!risposta.ok || !corpo.articolo)
      return { dati: null, avviso: 'Starshop non ha risposto: ' + (corpo.errore ?? 'errore') + '.' };
    return { dati: { ...corpo.articolo, fonte: 'starshop' } };
  } catch {
    return { dati: null, avviso: 'Starshop non raggiungibile in questo momento.' };
  }
}

export type DatiAMano = {
  titolo: string;
  prezzo: number | null;
  categoria: Categoria | null;
  editore: string | null;
};

export function datiAManoValidi(v: unknown): { ok: true; dati: DatiAMano } | { ok: false; errore: string } {
  const d = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const titolo = typeof d.titolo === 'string' ? d.titolo.trim().slice(0, 200) : '';
  if (titolo.length < 2) return { ok: false, errore: 'Scrivi il titolo.' };
  const prezzo = d.prezzo === null || d.prezzo === '' || d.prezzo === undefined ? null : Number(d.prezzo);
  if (prezzo !== null && (!Number.isFinite(prezzo) || prezzo < 0 || prezzo > 10_000))
    return { ok: false, errore: 'Prezzo non valido.' };
  const categoria = (CATEGORIE as readonly unknown[]).includes(d.categoria)
    ? (d.categoria as Categoria)
    : null;
  const editore = typeof d.editore === 'string' ? d.editore.trim().slice(0, 100) || null : null;
  return {
    ok: true,
    dati: { titolo, prezzo: prezzo === null ? null : Math.round(prezzo * 100) / 100, categoria, editore },
  };
}

/* ---------- Copie e stato ---------- */

function statoDopo(tipo: (typeof TIPI_MOVIMENTO)[number], prima: Stato, copie: number): Stato {
  if (copie === 0) return 'esaurito';
  if (tipo === 'carico') return 'appena_arrivato';
  return prima === 'appena_arrivato' ? 'appena_arrivato' : 'disponibile';
}

export type EsitoMovimento = { ok: true; articolo: Articolo } | { ok: false; errore: string; stato: number };

/** Cambia le copie e registra il movimento. Vale solo se nel frattempo nessuno ha cambiato le copie (due scansioni
    insieme da due dispositivi non si sovrascrivono). */
export async function muovi(
  articolo: Articolo,
  tipo: (typeof TIPI_MOVIMENTO)[number],
  quante: number,
): Promise<EsitoMovimento> {
  const prima = articolo.copie;
  const dopo = tipo === 'rettifica' ? quante : tipo === 'vendita' ? prima - quante : prima + quante;
  if (tipo === 'vendita' && prima === 0)
    return { ok: false, errore: 'Risultano già 0 copie: niente da togliere.', stato: 409 };
  if (dopo < 0 || dopo > COPIE_MASSIME)
    return { ok: false, errore: 'Numero di copie non valido.', stato: 400 };

  const stato = statoDopo(tipo, articolo.stato, dopo);
  const dataArrivo = tipo === 'carico' ? oggi() : articolo.dataArrivo;
  const [aggiornato] = await db()
    .update(articoli)
    .set({ copie: dopo, stato, dataArrivo, aggiornatoIl: adesso() })
    .where(and(eq(articoli.id, articolo.id), eq(articoli.copie, prima)))
    .returning();
  if (!aggiornato) return { ok: false, errore: 'Le copie sono cambiate nel frattempo: riprova.', stato: 409 };
  await db().insert(movimenti).values({
    articoloId: articolo.id,
    tipo,
    copiePrima: prima,
    copieDopo: dopo,
    statoPrima: articolo.stato,
    arrivoPrima: articolo.dataArrivo,
  });
  return { ok: true, articolo: aggiornato };
}

/** Annulla l'ultimo movimento dell'articolo (per esempio una scansione sbagliata), solo se è ancora l'ultimo. */
export async function annullaUltimo(articoloId: string): Promise<EsitoMovimento> {
  const articolo = await articoloPerId(articoloId);
  if (!articolo) return { ok: false, errore: 'Articolo non trovato.', stato: 404 };
  const [ultimo] = await db()
    .select()
    .from(movimenti)
    .where(and(eq(movimenti.articoloId, articoloId), eq(movimenti.annullato, false)))
    .orderBy(desc(movimenti.id))
    .limit(1);
  if (!ultimo) return { ok: false, errore: 'Non c’è niente da annullare.', stato: 409 };
  if (ultimo.copieDopo !== articolo.copie)
    return { ok: false, errore: 'Le copie sono cambiate dopo: correggile a mano.', stato: 409 };
  const [[aggiornato]] = await db().batch([
    db()
      .update(articoli)
      .set({
        copie: ultimo.copiePrima,
        stato: ultimo.statoPrima,
        dataArrivo: ultimo.arrivoPrima,
        aggiornatoIl: adesso(),
      })
      .where(and(eq(articoli.id, articoloId), eq(articoli.copie, ultimo.copieDopo)))
      .returning(),
    db().update(movimenti).set({ annullato: true }).where(eq(movimenti.id, ultimo.id)),
  ]);
  if (!aggiornato) return { ok: false, errore: 'Le copie sono cambiate nel frattempo: riprova.', stato: 409 };
  return { ok: true, articolo: aggiornato };
}

/* ---------- Scansione ---------- */

export type EsitoScansione =
  | {
      ok: true;
      articolo: Articolo;
      creato: boolean;
      provenienza?: 'uscite' | 'starshop' | 'mano';
      avviso?: string;
    }
  | { ok: false; errore: string; stato: number; daScrivereAMano?: boolean; avviso?: string };

/** Il cuore della pistola: trova (o crea) l'articolo e applica l'azione scelta, una copia alla volta. */
export async function scansiona(
  codice: string,
  azione: Azione,
  aMano: DatiAMano | null,
): Promise<EsitoScansione> {
  let articolo = await articoloPerCodice(codice);
  let creato = false;
  let provenienza: 'uscite' | 'starshop' | 'mano' | undefined;
  let avviso: string | undefined;

  if (!articolo) {
    if (azione === 'cerca' || azione === 'vendita' || azione === 'rettifica')
      return {
        ok: false,
        stato: 404,
        errore: 'Non è in magazzino. Per aggiungerlo usa "È arrivato" o "Già in negozio".',
      };
    let dati = await datiDalleUscite(codice);
    provenienza = 'uscite';
    if (!dati) {
      const esito = await datiDaStarshop(codice);
      dati = esito.dati;
      avviso = esito.avviso;
      provenienza = 'starshop';
    }
    if (!dati && aMano) {
      provenienza = 'mano';
      dati = {
        codiceStarshop: 'MAN-' + codice,
        ean: /^[0-9]{8,13}$/.test(codice) ? codice : null,
        titolo: aMano.titolo,
        prezzoListino: aMano.prezzo,
        categoria: aMano.categoria,
        editore: aMano.editore,
        fonte: 'manuale',
      };
    }
    if (!dati)
      return {
        ok: false,
        stato: 404,
        daScrivereAMano: true,
        avviso,
        errore: 'Codice sconosciuto: scrivi i dati.',
      };
    const [nuovo] = await db()
      .insert(articoli)
      .values({ ...dati, stato: 'da_verificare', copie: 0, visibile: true })
      .onConflictDoNothing()
      .returning();
    articolo = nuovo ?? (await articoloPerCodice(dati.codiceStarshop));
    if (!articolo) return { ok: false, stato: 500, errore: 'Articolo non salvato: riprova.' };
    creato = !!nuovo;
  }

  if (azione === 'cerca') return { ok: true, articolo, creato, provenienza, avviso };
  const esito = await muovi(articolo, azione, 1);
  if (!esito.ok) return esito;
  return { ok: true, articolo: esito.articolo, creato, provenienza, avviso };
}

/* ---------- Scheda, prenotazioni collegate, elenco ---------- */

/** Prenotazioni aperte (non ancora arrivate) per questo articolo: per codice o per l'uscita con lo stesso codice. */
export async function prenotazioniInAttesa(articolo: Articolo) {
  const codici = [articolo.ean, articolo.codiceStarshop, ...articolo.eanAlt].filter((c): c is string => !!c);
  const usciteCollegate = db()
    .select({ id: uscite.id })
    .from(uscite)
    .where(or(inArray(uscite.ean, codici), inArray(uscite.riferimentoEsterno, codici)));
  return db()
    .select({
      id: prenotazioni.id,
      cliente: utenti.name,
      copie: prenotazioni.copie,
      stato: prenotazioni.stato,
      creataIl: prenotazioni.creataIl,
    })
    .from(prenotazioni)
    .innerJoin(utenti, eq(utenti.id, prenotazioni.utenteId))
    .where(
      and(
        inArray(prenotazioni.stato, ['richiesta', 'confermata']),
        or(inArray(prenotazioni.codiceProdotto, codici), inArray(prenotazioni.uscitaId, usciteCollegate)),
      ),
    )
    .orderBy(asc(prenotazioni.creataIl));
}

export async function schedaArticolo(articolo: Articolo) {
  const [inAttesa, ultimi] = await Promise.all([
    prenotazioniInAttesa(articolo),
    db()
      .select()
      .from(movimenti)
      .where(eq(movimenti.articoloId, articolo.id))
      .orderBy(desc(movimenti.id))
      .limit(10),
  ]);
  return {
    articolo: {
      ...articolo,
      categoriaSito: categoriaDaStarshop(articolo.categoria, articolo.sottoCategoria),
    },
    prenotazioni: inAttesa,
    movimenti: ultimi,
  };
}

const PER_PAGINA = 50;

export async function elencoMagazzino(filtro: FiltroMagazzino, cerca: string, pagina: number) {
  const condizioni: (SQL | undefined)[] = [
    filtro === 'in-negozio' ? gt(articoli.copie, 0) : undefined,
    filtro === 'esauriti' ? and(eq(articoli.copie, 0), eq(articoli.visibile, true)) : undefined,
    filtro === 'nascosti' ? eq(articoli.visibile, false) : undefined,
    cerca
      ? or(
          like(articoli.titolo, `%${cerca}%`),
          like(articoli.editore, `%${cerca}%`),
          eq(articoli.ean, cerca),
          eq(articoli.codiceStarshop, cerca.toUpperCase()),
        )
      : undefined,
  ];
  const dove = and(...condizioni);
  const [righe, [totale]] = await Promise.all([
    db()
      .select()
      .from(articoli)
      .where(dove)
      .orderBy(desc(articoli.aggiornatoIl))
      .limit(PER_PAGINA)
      .offset((pagina - 1) * PER_PAGINA),
    db().select({ n: count() }).from(articoli).where(dove),
  ]);
  return { articoli: righe, totale: totale?.n ?? 0, perPagina: PER_PAGINA };
}

/** Numeri in cima alla sezione: titoli e copie in negozio, esauriti, e cosa è successo oggi. */
export async function riepilogoMagazzino() {
  const inizioGiorno = oggi() + 'T00:00:00Z';
  const [[negozio], [esauriti], oggiPerTipo] = await Promise.all([
    db()
      .select({ titoli: count(), copie: sql<number>`coalesce(sum(${articoli.copie}), 0)` })
      .from(articoli)
      .where(gt(articoli.copie, 0)),
    db()
      .select({ n: count() })
      .from(articoli)
      .where(and(eq(articoli.copie, 0), eq(articoli.visibile, true))),
    db()
      .select({ tipo: movimenti.tipo, n: count() })
      .from(movimenti)
      .where(and(eq(movimenti.annullato, false), sql`${movimenti.creatoIl} >= ${inizioGiorno}`))
      .groupBy(movimenti.tipo),
  ]);
  const oggiN = (tipo: string) => oggiPerTipo.find((r) => r.tipo === tipo)?.n ?? 0;
  return {
    titoliInNegozio: negozio?.titoli ?? 0,
    copieInNegozio: Number(negozio?.copie ?? 0),
    esauriti: esauriti?.n ?? 0,
    oggi: { caricate: oggiN('carico') + oggiN('inventario'), vendute: oggiN('vendita') },
  };
}

export async function modificaArticolo(
  id: string,
  campi: { visibile?: boolean; titolo?: string; prezzoListino?: number | null; categoria?: Categoria | null },
) {
  const [aggiornato] = await db()
    .update(articoli)
    .set({ ...campi, aggiornatoIl: adesso() })
    .where(eq(articoli.id, id))
    .returning();
  return aggiornato ?? null;
}

/** Elimina un articolo (scansione o dati sbagliati): solo se non ha copie, per non perdere merce per errore. */
export async function eliminaArticolo(id: string) {
  const tolti = await db()
    .delete(articoli)
    .where(and(eq(articoli.id, id), eq(articoli.copie, 0)))
    .returning({ id: articoli.id });
  return tolti.length > 0;
}
