/* Isola dell'area gestore: il magazzino con la pistola. Si sceglie cosa si sta facendo (arrivato, già in negozio,
   venduto, solo cerca) e si scansiona: la pistola scrive il codice e preme Invio. Le scansioni fatte di fila si
   mettono in coda e partono una alla volta. Sotto, l'elenco degli articoli con le copie. */
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { chiamaGestore, dataBreve, euro, mettiInEvidenza } from '../../../lib/gestore-browser';
import css from './Gestore.module.css';
import mag from './Magazzino.module.css';

type Articolo = {
  id: string;
  codiceStarshop: string;
  ean: string | null;
  titolo: string;
  editore: string | null;
  prezzoListino: number | null;
  copertina: string | null;
  stato: 'annunciato' | 'appena_arrivato' | 'disponibile' | 'esaurito' | 'da_verificare';
  copie: number;
  dataArrivo: string | null;
  visibile: boolean;
  fonte: 'starshop' | 'manuale';
  categoriaSito?: string | null;
};
type Movimento = {
  id: number;
  tipo: string;
  copiePrima: number;
  copieDopo: number;
  annullato: boolean;
  creatoIl: string;
};
type InAttesa = { id: string; cliente: string; copie: number; stato: string };
type Scheda = { articolo: Articolo; prenotazioni: InAttesa[]; movimenti: Movimento[] };
type Riepilogo = {
  titoliInNegozio: number;
  copieInNegozio: number;
  esauriti: number;
  oggi: { caricate: number; vendute: number };
};
type Azione = 'carico' | 'vendita' | 'cerca';
type Esito = { tipo: 'ok' | 'errore'; testo: string };

const AZIONI: { valore: Azione; testo: string; spiega: string }[] = [
  {
    valore: 'carico',
    testo: 'È arrivato +1',
    spiega: 'una copia in più (merce dal fornitore o scaffale da contare): compare come "appena arrivato"',
  },

  {
    valore: 'vendita',
    testo: 'Venduto / tolgo −1',
    spiega: 'una copia in meno; a 0 copie diventa "esaurito"',
  },
  { valore: 'cerca', testo: 'Solo cerca', spiega: 'mostra i dati senza cambiare niente' },
];
const FILTRI = [
  { valore: 'in-negozio', testo: 'In negozio' },
  { valore: 'esauriti', testo: 'Esauriti' },
  { valore: 'nascosti', testo: 'Tolti dal sito' },
  { valore: 'tutti', testo: 'Tutti' },
];
const CATEGORIE = [
  { valore: 'manga', testo: 'Manga' },
  { valore: 'fumetti', testo: 'Fumetti' },
  { valore: 'tcg', testo: 'TCG' },
  { valore: 'giochi', testo: 'Giochi' },
  { valore: 'figure', testo: 'Figure e Funko' },
  { valore: 'gadget', testo: 'Gadget' },
];
const NOME_MOVIMENTO: Record<string, string> = {
  carico: 'arrivato',
  vendita: 'venduto',
  rettifica: 'copie corrette',
};
const PER_PAGINA = 50;

function statoLeggibile(a: Articolo) {
  if (a.copie === 0) return a.stato === 'esaurito' ? 'Esaurito' : 'Non contato';
  return a.stato === 'appena_arrivato' ? 'Appena arrivato' : 'Disponibile';
}

/* Un bip breve: alto se la scansione è andata, basso se no (utile quando si guarda la merce, non lo schermo). */
function bip(riuscito: boolean) {
  try {
    const audio = new AudioContext();
    const suono = audio.createOscillator();
    const volume = audio.createGain();
    suono.frequency.value = riuscito ? 1200 : 300;
    volume.gain.value = 0.08;
    suono.connect(volume).connect(audio.destination);
    suono.start();
    suono.stop(audio.currentTime + (riuscito ? 0.08 : 0.3));
    suono.onended = () => audio.close();
  } catch {
    /* senza audio si va avanti lo stesso */
  }
}

function Copertina({ chiave, grande }: { chiave: string | null; grande?: boolean }) {
  const classe = grande ? mag.copertinaGrande : css.copertina;
  return chiave ? (
    <img className={classe} src={'/file/' + chiave} alt="" loading="lazy" />
  ) : (
    <span className={classe} aria-hidden="true" />
  );
}

function ModuloAMano({
  codice,
  avviso,
  invia,
  annulla,
}: {
  codice: string;
  avviso?: string;
  invia: (dati: object) => void;
  annulla: () => void;
}) {
  function salva(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const prezzo = String(d.get('prezzo') ?? '')
      .replace(',', '.')
      .trim();
    invia({
      titolo: String(d.get('titolo') ?? ''),
      prezzo: prezzo === '' ? null : Number(prezzo),
      categoria: String(d.get('categoria') ?? '') || null,
      editore: String(d.get('editore') ?? ''),
    });
  }
  return (
    <form className={css.modulo} onSubmit={salva}>
      <p className={css.titolo}>Codice {codice}: non lo trovo né tra le uscite né su Starshop</p>
      {avviso && <p className={css.errore}>{avviso}</p>}
      <div className={css.griglia}>
        <label className={css.campo}>
          Titolo
          <input name="titolo" required minLength={2} maxLength={200} autoFocus />
        </label>
        <label className={css.campo}>
          Prezzo di copertina (€)
          <input name="prezzo" inputMode="decimal" placeholder="es. 6,90" />
        </label>
        <label className={css.campo}>
          Categoria sul sito
          <select name="categoria" defaultValue="">
            <option value="">nessuna (non compare negli elenchi)</option>
            {CATEGORIE.map((c) => (
              <option key={c.valore} value={c.valore}>
                {c.testo}
              </option>
            ))}
          </select>
        </label>
        <label className={css.campo}>
          Editore o marca
          <input name="editore" maxLength={100} />
        </label>
      </div>
      <div className={css.azioni}>
        <button className={css.azione}>Salva e continua</button>
        <button type="button" className={`${css.azione} ${css.secondaria}`} onClick={annulla}>
          Lascia stare
        </button>
      </div>
    </form>
  );
}

function SchedaArticolo({
  scheda,
  cambia,
}: {
  scheda: Scheda;
  cambia: (corpo: object, metodo?: 'PATCH' | 'DELETE') => Promise<void>;
}) {
  const { articolo, prenotazioni, movimenti } = scheda;
  const [copie, setCopie] = useState(String(articolo.copie));
  const [modifica, setModifica] = useState(false);
  const [avvisati, setAvvisati] = useState('');
  useEffect(() => setCopie(String(articolo.copie)), [articolo.copie]);
  const ultimoAttivo = movimenti.find((m) => !m.annullato);

  async function segnaArrivate() {
    let fatte = 0;
    for (const p of prenotazioni) {
      try {
        await chiamaGestore('prenotazioni', 'PATCH', { id: p.id, stato: 'arrivata' });
        fatte++;
      } catch {
        /* le altre si provano lo stesso */
      }
    }
    setAvvisati(`${fatte} ${fatte === 1 ? 'cliente avvisato' : 'clienti avvisati'} per email.`);
    await cambia({ id: articolo.id, aggiorna: true });
  }

  function salvaDati(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const prezzo = String(d.get('prezzo') ?? '')
      .replace(',', '.')
      .trim();
    cambia({ id: articolo.id, titolo: d.get('titolo'), prezzo: prezzo === '' ? null : Number(prezzo) }).then(
      () => setModifica(false),
    );
  }

  return (
    <div className={mag.scheda}>
      <Copertina chiave={articolo.copertina} grande />
      <div className={mag.dati}>
        <a
          className={css.titolo}
          href={'/prodotto/' + encodeURIComponent(articolo.ean || articolo.codiceStarshop)}
        >
          {articolo.titolo}
        </a>
        <p className={css.dettaglio}>
          {[articolo.editore, euro(articolo.prezzoListino), articolo.ean || articolo.codiceStarshop]
            .filter(Boolean)
            .join(' · ')}
          {articolo.fonte === 'manuale' && ' · scritto a mano'}
        </p>

        <div className={mag.copie}>
          <button
            type="button"
            className={mag.passo}
            aria-label="Una copia in meno"
            disabled={articolo.copie === 0}
            onClick={() => cambia({ id: articolo.id, copie: articolo.copie - 1 })}
          >
            −
          </button>
          <span className={mag.numero}>
            {articolo.copie}
            <small>{articolo.copie === 1 ? 'copia' : 'copie'}</small>
          </span>
          <button
            type="button"
            className={mag.passo}
            aria-label="Una copia in più"
            onClick={() => cambia({ id: articolo.id, copie: articolo.copie + 1 })}
          >
            +
          </button>
          <span className={`${css.stato} ${articolo.copie > 0 ? css.verde : css.grigio}`}>
            {statoLeggibile(articolo)}
          </span>
        </div>

        <div className={css.campi}>
          <label>
            Copie contate
            <input
              className={mag.campoCopie}
              type="number"
              min={0}
              max={9999}
              value={copie}
              onChange={(e) => setCopie(e.target.value)}
            />
          </label>
          <button
            type="button"
            className={`${css.azione} ${css.secondaria}`}
            disabled={copie === String(articolo.copie) || copie === ''}
            onClick={() => cambia({ id: articolo.id, copie: Number(copie) })}
          >
            Imposta
          </button>
          {ultimoAttivo && (
            <button
              type="button"
              className={css.togli}
              onClick={() => cambia({ id: articolo.id, annulla: true })}
            >
              Annulla l'ultima operazione ({NOME_MOVIMENTO[ultimoAttivo.tipo]}, {ultimoAttivo.copiePrima} →{' '}
              {ultimoAttivo.copieDopo})
            </button>
          )}
        </div>

        <div className={css.campi}>
          <label>
            <input
              type="checkbox"
              checked={articolo.visibile}
              onChange={(e) => cambia({ id: articolo.id, visibile: e.target.checked })}
            />
            Sul sito
          </label>
          <label>
            Categoria
            <select
              value={articolo.categoriaSito ?? ''}
              onChange={(e) => cambia({ id: articolo.id, categoria: e.target.value || null })}
            >
              <option value="">nessuna (non compare)</option>
              {CATEGORIE.map((c) => (
                <option key={c.valore} value={c.valore}>
                  {c.testo}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={css.togli} onClick={() => setModifica(!modifica)}>
            Correggi titolo e prezzo
          </button>
          {articolo.visibile && (
            <button
              type="button"
              className={css.togli}
              onClick={() =>
                mettiInEvidenza(articolo.ean || articolo.codiceStarshop).then(
                  () => setAvvisati('Ora è in evidenza nella home.'),
                  (e) => setAvvisati((e as Error).message),
                )
              }
            >
              Metti in evidenza in home
            </button>
          )}
          {articolo.copie === 0 && (
            <button
              type="button"
              className={css.togli}
              onClick={() => {
                if (confirm('Eliminare questo articolo dal magazzino? Serve per gli errori di scansione.'))
                  cambia({ id: articolo.id }, 'DELETE');
              }}
            >
              Elimina
            </button>
          )}
        </div>

        {modifica && (
          <form className={css.modulo} onSubmit={salvaDati}>
            <div className={css.griglia}>
              <label className={css.campo}>
                Titolo
                <input name="titolo" defaultValue={articolo.titolo} required minLength={2} maxLength={200} />
              </label>
              <label className={css.campo}>
                Prezzo di copertina (€)
                <input
                  name="prezzo"
                  inputMode="decimal"
                  defaultValue={articolo.prezzoListino?.toFixed(2).replace('.', ',') ?? ''}
                />
              </label>
            </div>
            <div className={css.azioni}>
              <button className={css.azione}>Salva</button>
            </div>
          </form>
        )}

        {prenotazioni.length > 0 && (
          <div className={mag.prenotato}>
            <p>
              <b>
                {prenotazioni.length === 1
                  ? '1 cliente lo aspetta'
                  : `${prenotazioni.length} clienti lo aspettano`}
              </b>{' '}
              (
              {prenotazioni
                .map((p) => `${p.cliente}, ${p.copie} ${p.copie === 1 ? 'copia' : 'copie'}`)
                .join('; ')}
              )
            </p>
            <button type="button" className={css.azione} onClick={segnaArrivate}>
              Segna arrivate e avvisa i clienti
            </button>
          </div>
        )}
        {avvisati && <p className={css.messaggio}>{avvisati}</p>}

        {movimenti.length > 0 && (
          <details className={mag.storia}>
            <summary>Ultime operazioni</summary>
            <ul>
              {movimenti.map((m) => (
                <li key={m.id} className={m.annullato ? mag.annullato : undefined}>
                  {dataBreve(m.creatoIl)}{' '}
                  {new Date(m.creatoIl).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} ·{' '}
                  {NOME_MOVIMENTO[m.tipo]} · {m.copiePrima} → {m.copieDopo}
                  {m.annullato && ' (annullata)'}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}

export default function MagazzinoGestore() {
  const [azione, setAzione] = useState<Azione>('carico');
  const [scheda, setScheda] = useState<Scheda | null>(null);
  const [esito, setEsito] = useState<Esito | null>(null);
  const [aMano, setAMano] = useState<{ codice: string; azione: Azione; avviso?: string } | null>(null);
  const [inCoda, setInCoda] = useState(0);
  const [filtro, setFiltro] = useState('in-negozio');
  const [cerca, setCerca] = useState('');
  const [pagina, setPagina] = useState(1);
  const [elenco, setElenco] = useState<{ articoli: Articolo[]; totale: number; riepilogo: Riepilogo } | null>(
    null,
  );
  const campo = useRef<HTMLInputElement>(null);
  const coda = useRef<{ codice: string; azione: Azione }[]>([]);
  const lavora = useRef(false);

  const caricaElenco = useCallback(async () => {
    const parametri = new URLSearchParams({ filtro, cerca, pagina: String(pagina) });
    try {
      setElenco(await chiamaGestore('magazzino?' + parametri));
    } catch (e) {
      setEsito({ tipo: 'errore', testo: (e as Error).message });
    }
  }, [filtro, cerca, pagina]);

  useEffect(() => {
    const attesa = setTimeout(caricaElenco, cerca ? 300 : 0);
    return () => clearTimeout(attesa);
  }, [caricaElenco, cerca]);

  async function scansiona(codice: string, scelta: Azione, datiAMano?: object) {
    const risposta = await fetch('/api/gestore/magazzino', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ codice, azione: scelta, ...(datiAMano ? { aMano: datiAMano } : {}) }),
    });
    if (risposta.status === 401) location.href = '/accedi?torna=/gestore%23magazzino';
    const dati = await risposta.json().catch(() => ({}));
    if (!risposta.ok) {
      bip(false);
      if (dati.daScrivereAMano) {
        setAMano({ codice, azione: scelta, avviso: dati.avviso });
        coda.current = [];
      }
      setEsito({ tipo: 'errore', testo: `${codice}: ${dati.errore ?? 'non riuscito'}` });
      return;
    }
    bip(true);
    setScheda(dati);
    const a: Articolo = dati.articolo;
    const nuovo = dati.creato ? ' (nuovo in magazzino)' : '';
    const testo =
      scelta === 'cerca'
        ? `${a.titolo}: ${a.copie} ${a.copie === 1 ? 'copia' : 'copie'}`
        : `${a.titolo}${nuovo}: ora ${a.copie} ${a.copie === 1 ? 'copia' : 'copie'}`;
    setEsito({ tipo: 'ok', testo: dati.avviso ? `${testo} · ${dati.avviso}` : testo });
  }

  async function svuotaCoda() {
    if (lavora.current) return;
    lavora.current = true;
    while (coda.current.length) {
      const prossima = coda.current.shift()!;
      setInCoda(coda.current.length);
      await scansiona(prossima.codice, prossima.azione).catch(() =>
        setEsito({ tipo: 'errore', testo: 'Collegamento non riuscito: riprova.' }),
      );
    }
    lavora.current = false;
    setInCoda(0);
    caricaElenco();
  }

  function leggi(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const codice = campo.current?.value.trim() ?? '';
    if (!codice) return;
    campo.current!.value = '';
    setAMano(null);
    coda.current.push({ codice, azione });
    setInCoda(coda.current.length);
    svuotaCoda();
  }

  async function inviaAMano(dati: object) {
    if (!aMano) return;
    const { codice, azione: scelta } = aMano;
    setAMano(null);
    await scansiona(codice, scelta, dati);
    caricaElenco();
    campo.current?.focus();
  }

  async function cambia(corpo: object, metodo: 'PATCH' | 'DELETE' = 'PATCH') {
    try {
      if ('aggiorna' in corpo) {
        const id = (corpo as { id: string }).id;
        setScheda(await chiamaGestore('magazzino?id=' + encodeURIComponent(id)));
      } else if (metodo === 'DELETE') {
        await chiamaGestore('magazzino', 'DELETE', corpo);
        setScheda(null);
        setEsito({ tipo: 'ok', testo: 'Articolo eliminato.' });
      } else {
        setScheda(await chiamaGestore('magazzino', 'PATCH', corpo));
      }
      caricaElenco();
    } catch (e) {
      setEsito({ tipo: 'errore', testo: (e as Error).message });
    }
  }

  async function apri(id: string) {
    try {
      setScheda(await chiamaGestore('magazzino?id=' + encodeURIComponent(id)));
      setEsito(null);
      campo.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {
      setEsito({ tipo: 'errore', testo: (e as Error).message });
    }
  }

  const r = elenco?.riepilogo;
  const scelta = AZIONI.find((a) => a.valore === azione)!;
  return (
    <div className={mag.magazzino}>
      {r && (
        <p className={css.conteggio}>
          In negozio {r.titoliInNegozio} titoli, {r.copieInNegozio} copie · {r.esauriti} esauriti · oggi +
          {r.oggi.caricate} caricate, −{r.oggi.vendute} vendute
        </p>
      )}

      <div className={mag.azioni} role="group" aria-label="Cosa stai facendo">
        {AZIONI.map((a) => (
          <button
            key={a.valore}
            type="button"
            className={`${mag.modo} ${mag[a.valore]}`}
            aria-pressed={azione === a.valore}
            onClick={() => {
              setAzione(a.valore);
              campo.current?.focus();
            }}
          >
            {a.testo}
          </button>
        ))}
      </div>
      <p className={css.dettaglio}>Ogni scansione: {scelta.spiega}.</p>

      <form className={mag.lettore} onSubmit={leggi}>
        <input
          ref={campo}
          className={mag.codice}
          name="codice"
          autoFocus
          autoComplete="off"
          inputMode="numeric"
          placeholder="Scansiona o scrivi il codice e premi Invio"
          aria-label="Codice a barre, ISBN o codice Starshop"
        />
        <button className={css.azione}>Vai</button>
      </form>
      {inCoda > 0 && <p className={css.conteggio}>In coda: {inCoda}</p>}
      {esito && (
        <p className={esito.tipo === 'ok' ? mag.ok : css.errore} role="status">
          {esito.testo}
        </p>
      )}

      {aMano && (
        <ModuloAMano
          codice={aMano.codice}
          avviso={aMano.avviso}
          invia={inviaAMano}
          annulla={() => {
            setAMano(null);
            campo.current?.focus();
          }}
        />
      )}
      {scheda && <SchedaArticolo scheda={scheda} cambia={cambia} />}

      <h3 className={mag.sottotitolo}>Articoli</h3>
      <div className={css.barra}>
        {FILTRI.map((f) => (
          <button
            key={f.valore}
            type="button"
            className={css.filtro}
            aria-pressed={filtro === f.valore}
            onClick={() => {
              setFiltro(f.valore);
              setPagina(1);
            }}
          >
            {f.testo}
          </button>
        ))}
        <input
          className={css.cerca}
          type="search"
          placeholder="Cerca titolo, editore o codice"
          value={cerca}
          onChange={(e) => {
            setCerca(e.target.value);
            setPagina(1);
          }}
        />
      </div>
      {elenco && (
        <>
          <p className={css.conteggio}>{elenco.totale} articoli</p>
          {elenco.articoli.length ? (
            <ul className={css.elenco}>
              {elenco.articoli.map((a) => (
                <li key={a.id} className={`${css.voce} ${mag.voceArticolo} ${a.visibile ? '' : css.spenta}`}>
                  <Copertina chiave={a.copertina} />
                  <div className={mag.riga}>
                    <button type="button" className={`${css.titolo} ${mag.apri}`} onClick={() => apri(a.id)}>
                      {a.titolo}
                    </button>
                    <p className={css.dettaglio}>
                      {[
                        a.editore,
                        euro(a.prezzoListino),
                        a.dataArrivo && 'arrivato il ' + dataBreve(a.dataArrivo),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <span className={`${css.stato} ${a.copie > 0 ? css.verde : css.grigio} ${mag.copieRiga}`}>
                    {a.copie} · {statoLeggibile(a)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={css.vuoto}>Nessun articolo qui. Scansiona la merce per riempire il magazzino.</p>
          )}
          {elenco.totale > PER_PAGINA && (
            <div className={css.pagine}>
              <button
                type="button"
                className={css.filtro}
                disabled={pagina === 1}
                onClick={() => setPagina(pagina - 1)}
              >
                ← Indietro
              </button>
              Pagina {pagina} di {Math.ceil(elenco.totale / PER_PAGINA)}
              <button
                type="button"
                className={css.filtro}
                disabled={pagina * PER_PAGINA >= elenco.totale}
                onClick={() => setPagina(pagina + 1)}
              >
                Avanti →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
