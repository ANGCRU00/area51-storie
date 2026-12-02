/* Da una riga del database (articolo del magazzino o uscita) a un `Prodotto`, l'oggetto unico che usano tutte
   le pagine: categoria del sito, serie e volume, disponibilità, indirizzo della copertina. */
import type { Articolo, Uscita } from '../../db';
import { giorniFa, oggi } from './formati';
import { autoreLeggibile, edizione, serieEVolume } from './titoli';
import { CATEGORIE, type Categoria, type Disponibilita, type Prodotto } from './tipi';

const SOTTOCATEGORIE_FUMETTI = [
  'FUMETTO U.S.A.',
  'FUMETTO ITALIANO',
  'FUMETTO FRANCO-BELGA',
  'FUMETTO SPAGNOLO',
  'ILLUSTRAZIONE',
];

/** Categoria del sito: già scritta (articoli creati dalle uscite, a mano o corretti dal gestore) oppure ricavata da
    categoria e sottocategoria Starshop con la stessa regola della sincronizzazione (privato/worker-starshop). */
export function categoriaDaStarshop(
  categoria: string | null,
  sottocategoria: string | null,
): Categoria | null {
  if ((CATEGORIE as readonly (string | null)[]).includes(categoria)) return categoria as Categoria;
  const cat = (categoria ?? '').trim().toUpperCase();
  const sotto = (sottocategoria ?? '').trim().toUpperCase();

  if (cat === 'PUBBLICAZIONI') {
    if (sotto === 'FUMETTO MANGA') return 'manga';
    if (SOTTOCATEGORIE_FUMETTI.includes(sotto) || sotto.startsWith('FUMETTO D')) return 'fumetti';
    return null;
  }
  if (sotto === 'GIOCHI DI CARTE' && (cat === 'GIOCHI' || cat === 'GADGET')) return 'tcg';
  if (cat === 'GIOCHI' && (sotto === 'GIOCHI DA TAVOLO' || sotto === 'GIOCHI DI RUOLO')) return 'giochi';
  return null;
}

export const urlCopertina = (chiaveFile: string | null) => (chiaveFile ? '/file/' + chiaveFile : null);

const codiceSerieDaRiferimento = (riferimento: string | null) =>
  riferimento ? riferimento.replace(/\d{4}$/, '') : null;

export const GIORNI_APPENA_ARRIVATO = 7;

function disponibilitaArticolo(articolo: Articolo): Disponibilita {
  switch (articolo.stato) {
    case 'esaurito':
      return 'esaurito';
    case 'appena_arrivato':
      return articolo.dataArrivo && articolo.dataArrivo >= giorniFa(GIORNI_APPENA_ARRIVATO)
        ? 'appena_arrivato'
        : 'in_negozio';
    case 'annunciato':
      return 'preordine';
    default:
      return 'in_negozio';
  }
}

export function daArticolo(articolo: Articolo): Prodotto {
  const categoria = categoriaDaStarshop(articolo.categoria, articolo.sottoCategoria);
  const numero = articolo.numero == null ? null : String(articolo.numero);
  return {
    codice: articolo.ean || articolo.codiceStarshop,
    tipo: 'magazzino',
    ean: articolo.ean,
    titolo: articolo.titolo,
    ...serieEVolume(articolo.titolo, numero, categoria),
    edizione: edizione(articolo.titolo, categoria),
    autore: autoreLeggibile(articolo.autore),
    editore: articolo.editore,
    numero,
    prezzo: articolo.prezzoListino,
    dataUscita: articolo.dataUscita,
    dataLimite: null,
    categoria,
    copertina: urlCopertina(articolo.copertina),
    disponibilita: disponibilitaArticolo(articolo),
    copie: articolo.copie,
    pagine: articolo.pagine,
    lingua: articolo.lingua,
    ristampa: null,
    origine: null,
    codiceSerie: articolo.codicePadre,
    generi: [],
    perAdulti: false,
  };
}

function disponibilitaUscita(uscita: Uscita): Disponibilita {
  if (uscita.statoDistributore === 'esaurito') return 'esaurito_distributore';
  if (uscita.statoDistributore === 'non_ordinabile') return 'non_ordinabile';
  const giaUscita = !!uscita.dataUscita && uscita.dataUscita <= oggi();
  return giaUscita ? 'uscito' : 'preordine';
}

export function daUscita(uscita: Uscita): Prodotto {
  return {
    codice: uscita.ean || uscita.riferimentoEsterno || uscita.id,
    tipo: 'uscita',
    idUscita: uscita.id,
    ean: uscita.ean,
    titolo: uscita.titolo,
    ...serieEVolume(uscita.titolo, uscita.numero, uscita.categoria),
    edizione: edizione(uscita.titolo, uscita.categoria),
    autore: autoreLeggibile(uscita.autore),
    editore: uscita.editore,
    numero: uscita.numero,
    prezzo: uscita.prezzo,
    dataUscita: uscita.dataUscita,
    dataLimite: uscita.dataLimite,
    categoria: uscita.categoria,
    copertina: urlCopertina(uscita.copertina),
    disponibilita: disponibilitaUscita(uscita),
    pagine: uscita.pagine,
    lingua: uscita.lingua,
    ristampa: uscita.ristampa,
    origine: uscita.origine,
    codiceSerie: uscita.codicePadre ?? codiceSerieDaRiferimento(uscita.riferimentoEsterno),
    generi: [],
    perAdulti: false,
  };
}
