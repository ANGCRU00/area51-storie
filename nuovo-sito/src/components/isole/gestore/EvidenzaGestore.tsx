/* Isola dell'area gestore: quale prodotto è "in evidenza" nella home adesso, e il pulsante per tornare alla scelta
   automatica. Si aggiorna da sola quando un'altra sezione (Magazzino, Uscite) mette in evidenza un prodotto. */
import { useEffect, useState } from 'react';
import { chiamaGestore, EVENTO_EVIDENZA } from '../../../lib/gestore-browser';
import css from './Gestore.module.css';

type Attuale = {
  prodotto: { codice: string; titolo: string; copertina: string | null } | null;
  sceltoDalGestore: boolean;
};

export default function EvidenzaGestore() {
  const [attuale, setAttuale] = useState<Attuale | null>(null);
  const [errore, setErrore] = useState('');

  useEffect(() => {
    const leggi = () =>
      chiamaGestore<Attuale>('evidenza')
        .then(setAttuale)
        .catch((e) => setErrore((e as Error).message));
    leggi();
    window.addEventListener(EVENTO_EVIDENZA, leggi);
    return () => window.removeEventListener(EVENTO_EVIDENZA, leggi);
  }, []);

  async function automatico() {
    try {
      setAttuale(await chiamaGestore<Attuale>('evidenza', 'DELETE'));
    } catch (e) {
      setErrore((e as Error).message);
    }
  }

  if (errore) return <p className={css.errore}>{errore}</p>;
  if (!attuale) return null;
  const p = attuale.prodotto;
  return (
    <div className={css.evidenzaAttuale}>
      {p?.copertina ? (
        <img className={css.copertina} src={p.copertina} alt="" width="48" height="72" />
      ) : (
        <span className={css.copertina} aria-hidden="true" />
      )}
      <div className={css.elenco}>
        <p className={css.dettaglio}>
          In evidenza nella home{' '}
          {attuale.sceltoDalGestore
            ? '(scelto da te)'
            : '(scelto dal sito: l’ultimo arrivo o la prossima uscita)'}
        </p>
        {p ? (
          <a className={css.titolo} href={'/prodotto/' + encodeURIComponent(p.codice)}>
            {p.titolo}
          </a>
        ) : (
          <p className={css.titolo}>Nessun prodotto: la home mostra la foto del negozio</p>
        )}
        <p className={css.dettaglio}>
          Per cambiarlo usa "Metti in evidenza" su un articolo del Magazzino o su un'uscita.
        </p>
      </div>
      {attuale.sceltoDalGestore && (
        <button type="button" className={`${css.azione} ${css.secondaria}`} onClick={automatico}>
          Lascia scegliere al sito
        </button>
      )}
    </div>
  );
}
