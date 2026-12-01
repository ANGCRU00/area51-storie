/* Isola dell'area gestore: eventi e tornei. Crea, modifica, pubblica (o lascia in bozza), elimina, e mostra gli
   iscritti di ogni evento. Un evento in bozza non si vede sul sito. */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { chiamaGestore, dataBreve, euro } from '../../../lib/gestore-browser';
import css from './Gestore.module.css';

type Evento = {
  id: string;
  titolo: string;
  linea: 'carte' | 'serate' | 'ruolo';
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
  occupati: number;
};
type Iscritto = { id: string; nome: string; email: string; telefono: string | null; creataIl: string };

const LINEE = [
  { valore: 'carte', testo: 'Carte in tavola (tornei, draft, prerelease)' },
  { valore: 'serate', testo: 'Una sera, mille mondi (giochi da tavolo)' },
  { valore: 'ruolo', testo: 'Il party è qui (gioco di ruolo)' },
];
const FILTRI = [
  { valore: 'prossimi', testo: 'Prossimi' },
  { valore: 'passati', testo: 'Passati' },
  { valore: 'tutti', testo: 'Tutti' },
];

const valore = (dati: FormData, nome: string) => String(dati.get(nome) ?? '').trim();

function ModuloEvento({ evento, chiudi }: { evento: Evento | null; chiudi: (salvato: boolean) => void }) {
  const [errore, setErrore] = useState('');
  const [invio, setInvio] = useState(false);

  async function salva(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dati = new FormData(e.currentTarget);
    const corpo = {
      ...(evento ? { id: evento.id } : {}),
      titolo: valore(dati, 'titolo'),
      linea: valore(dati, 'linea'),
      gioco: valore(dati, 'gioco'),
      tipo: valore(dati, 'tipo'),
      data: valore(dati, 'data'),
      ora: valore(dati, 'ora'),
      quota: valore(dati, 'quota') === '' ? null : Number(valore(dati, 'quota').replace(',', '.')),
      posti: valore(dati, 'posti') === '' ? null : Number(valore(dati, 'posti')),
      formato: valore(dati, 'formato'),
      premi: valore(dati, 'premi'),
      descrizione: valore(dati, 'descrizione'),
      pubblicato: dati.get('pubblicato') === 'si',
    };
    setInvio(true);
    setErrore('');
    try {
      await chiamaGestore('eventi', evento ? 'PATCH' : 'POST', corpo);
      chiudi(true);
    } catch (err) {
      setErrore((err as Error).message);
      setInvio(false);
    }
  }

  return (
    <form className={css.modulo} onSubmit={salva} noValidate>
      <h3 className={css.titolo}>{evento ? 'Modifica evento' : 'Nuovo evento'}</h3>
      <div className={css.griglia}>
        <label className={css.campo}>
          Titolo
          <input name="titolo" defaultValue={evento?.titolo} maxLength={120} required />
        </label>
        <label className={css.campo}>
          Tipo di evento
          <select name="linea" defaultValue={evento?.linea ?? 'carte'}>
            {LINEE.map((l) => (
              <option key={l.valore} value={l.valore}>
                {l.testo}
              </option>
            ))}
          </select>
        </label>
        <label className={css.campo}>
          Gioco (facoltativo)
          <input
            name="gioco"
            defaultValue={evento?.gioco ?? ''}
            maxLength={60}
            placeholder="Magic, Pokémon, D&D…"
          />
        </label>
        <label className={css.campo}>
          Formato dell'evento (facoltativo)
          <input
            name="tipo"
            defaultValue={evento?.tipo ?? ''}
            maxLength={60}
            placeholder="Torneo, draft, prerelease…"
          />
        </label>
        <label className={css.campo}>
          Data
          <input name="data" type="date" defaultValue={evento?.data} required />
        </label>
        <label className={css.campo}>
          Ora
          <input name="ora" type="time" defaultValue={evento?.ora} required />
        </label>
        <label className={css.campo}>
          Quota in euro (0 = gratis, vuoto = da definire)
          <input name="quota" inputMode="decimal" defaultValue={evento?.quota ?? ''} />
        </label>
        <label className={css.campo}>
          Posti (vuoto = senza limite)
          <input name="posti" type="number" min={1} max={500} defaultValue={evento?.posti ?? ''} />
        </label>
        <label className={css.campo}>
          Regole o formato di gioco (facoltativo)
          <input
            name="formato"
            defaultValue={evento?.formato ?? ''}
            maxLength={120}
            placeholder="Standard, Sealed…"
          />
        </label>
        <label className={css.campo}>
          In palio (facoltativo)
          <input name="premi" defaultValue={evento?.premi ?? ''} maxLength={300} />
        </label>
      </div>
      <label className={css.campo}>
        Descrizione (facoltativa)
        <textarea name="descrizione" rows={4} maxLength={1500} defaultValue={evento?.descrizione ?? ''} />
      </label>
      <label className={css.casella}>
        <input type="checkbox" name="pubblicato" value="si" defaultChecked={evento?.pubblicato ?? false} />
        Pubblicato sul sito (senza spunta resta in bozza, visibile solo qui)
      </label>
      <div className={css.azioni}>
        <button type="submit" className={css.azione} disabled={invio}>
          {invio ? 'Salvo…' : 'Salva'}
        </button>
        <button type="button" className={`${css.azione} ${css.secondaria}`} onClick={() => chiudi(false)}>
          Annulla
        </button>
      </div>
      {errore && <p className={css.errore}>{errore}</p>}
    </form>
  );
}

function ElencoIscritti({ eventoId }: { eventoId: string }) {
  const [iscritti, setIscritti] = useState<Iscritto[] | null>(null);
  useEffect(() => {
    chiamaGestore<{ iscritti: Iscritto[] }>('eventi?iscritti=' + encodeURIComponent(eventoId))
      .then((d) => setIscritti(d.iscritti))
      .catch(() => setIscritti([]));
  }, [eventoId]);
  if (iscritti === null) return <p className={css.vuoto}>Carico gli iscritti…</p>;
  if (!iscritti.length) return <p className={css.vuoto}>Ancora nessun iscritto.</p>;
  return (
    <ol className={css.iscritti}>
      {iscritti.map((i) => (
        <li key={i.id} className={css.dettaglio}>
          {i.nome} · <a href={'mailto:' + i.email}>{i.email}</a>
          {i.telefono && (
            <>
              {' · '}
              <a href={'tel:' + i.telefono.replace(/\s/g, '')}>{i.telefono}</a>
            </>
          )}
          {' · '}iscritto il {dataBreve(i.creataIl)}
        </li>
      ))}
    </ol>
  );
}

function RigaEvento({
  evento,
  modifica,
  aggiorna,
}: {
  evento: Evento;
  modifica: () => void;
  aggiorna: () => void;
}) {
  const [conIscritti, setConIscritti] = useState(false);
  const [errore, setErrore] = useState('');

  async function elimina() {
    const avviso = evento.occupati
      ? `Eliminare "${evento.titolo}"? Ci sono ${evento.occupati} iscritti: avvisali tu, il sito non manda email.`
      : `Eliminare "${evento.titolo}"?`;
    if (!confirm(avviso)) return;
    try {
      await chiamaGestore('eventi', 'DELETE', { id: evento.id });
      aggiorna();
    } catch (e) {
      setErrore((e as Error).message);
    }
  }

  const posti =
    evento.posti == null
      ? `${evento.occupati} iscritti, senza limite`
      : `${evento.occupati} / ${evento.posti} posti`;
  return (
    <li className={`${css.voce} ${evento.pubblicato ? '' : css.spenta}`}>
      <div className={css.riga}>
        <span className={css.titolo}>{evento.titolo}</span>
        <span className={`${css.stato} ${evento.pubblicato ? css.verde : ''}`}>
          {evento.pubblicato ? 'Pubblicato' : 'Bozza'}
        </span>
      </div>
      <p className={css.dettaglio}>
        {[
          dataBreve(evento.data) + ', ore ' + evento.ora,
          [evento.gioco, evento.tipo].filter(Boolean).join(' · '),
          evento.quota == null ? 'quota da definire' : evento.quota === 0 ? 'gratis' : euro(evento.quota),
          posti,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <div className={css.azioni}>
        <button type="button" className={css.azione} onClick={modifica}>
          Modifica
        </button>
        <button
          type="button"
          className={`${css.azione} ${css.secondaria}`}
          onClick={() => setConIscritti(!conIscritti)}
        >
          {conIscritti ? 'Nascondi iscritti' : `Iscritti (${evento.occupati})`}
        </button>
        <button type="button" className={`${css.azione} ${css.pericolo}`} onClick={elimina}>
          Elimina
        </button>
      </div>
      {conIscritti && <ElencoIscritti eventoId={evento.id} />}
      {errore && <p className={css.errore}>{errore}</p>}
    </li>
  );
}

export default function EventiGestore() {
  const [filtro, setFiltro] = useState('prossimi');
  const [elenco, setElenco] = useState<Evento[] | null>(null);
  const [errore, setErrore] = useState('');
  const [inModifica, setInModifica] = useState<Evento | 'nuovo' | null>(null);

  const carica = useCallback(async () => {
    setErrore('');
    try {
      setElenco((await chiamaGestore<{ eventi: Evento[] }>('eventi?filtro=' + filtro)).eventi);
    } catch (e) {
      setErrore((e as Error).message);
    }
  }, [filtro]);

  useEffect(() => {
    void carica();
  }, [carica]);

  function chiudi(salvato: boolean) {
    setInModifica(null);
    if (salvato) void carica();
  }

  if (inModifica) return <ModuloEvento evento={inModifica === 'nuovo' ? null : inModifica} chiudi={chiudi} />;

  return (
    <div>
      <div className={css.barra}>
        <button type="button" className={css.azione} onClick={() => setInModifica('nuovo')}>
          Nuovo evento
        </button>
        {FILTRI.map((f) => (
          <button
            key={f.valore}
            type="button"
            className={css.filtro}
            aria-pressed={filtro === f.valore}
            onClick={() => setFiltro(f.valore)}
          >
            {f.testo}
          </button>
        ))}
      </div>
      {errore && (
        <p className={css.errore} role="alert">
          {errore}
        </p>
      )}
      {elenco === null ? (
        <p className={css.vuoto}>Carico gli eventi…</p>
      ) : elenco.length === 0 ? (
        <p className={css.vuoto}>Nessun evento in questo elenco.</p>
      ) : (
        <ul className={css.elenco}>
          {elenco.map((e) => (
            <RigaEvento key={e.id} evento={e} modifica={() => setInModifica(e)} aggiorna={carica} />
          ))}
        </ul>
      )}
    </div>
  );
}
