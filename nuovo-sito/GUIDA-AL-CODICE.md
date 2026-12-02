# Guida al codice del nuovo sito

Questa guida è per chi non conosce le tecnologie usate. Spiega con parole semplici che cosa fa ogni pezzo e dove
trovarlo. I comandi per avviare e pubblicare il sito sono in `LEGGIMI.md`.

## 1. Il sito in una frase

Quando qualcuno apre una pagina, un piccolo programma su Cloudflare (il **Worker**) legge i dati dal **database**
(D1), costruisce la pagina in HTML e la manda al browser. Alcuni pezzi della pagina (le **isole**) poi si "accendono"
nel browser per diventare interattivi: il cuore dei preferiti, i moduli, l'area gestore.

```
Browser  ──richiesta──▶  Worker su Cloudflare  ──▶  D1 (database)   R2 (copertine e foto)
   ▲                         │                          ▲
   └──── pagina HTML ◀───────┘          Worker Starshop ┘ (ogni notte aggiorna le uscite)
```

## 2. Le tecnologie, una per una

| Nome                           | Che cos'è                                                                                                                                                                                                                                                                                                                                                                                                                       | Dove la trovi                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **TypeScript** (`.ts`, `.tsx`) | JavaScript con i **tipi**: oltre al valore si scrive che genere di dato è (testo, numero, elenco…). Se si sbaglia, l'editor lo segnala prima di provare. Tutto quello che sta dopo i due punti, per esempio `titolo: string`, è un tipo e non cambia cosa fa il programma.                                                                                                                                                      | quasi ovunque                                        |
| **Astro** (`.astro`)           | Lo strumento che costruisce le **pagine**. Un file `.astro` ha due parti: in alto, tra le due righe `---`, il codice che prepara i dati (gira sul server, il visitatore non lo vede); sotto, l'HTML della pagina con i dati inseriti tra graffe `{…}`. In fondo può avere `<style>` (vale solo per quel file) e `<script>` (gira nel browser).                                                                                  | `src/pages`, `src/components`, `src/layouts`         |
| **Pagine e indirizzi**         | Ogni file in `src/pages` è un indirizzo del sito: `src/pages/eventi.astro` → `/eventi`. Le parentesi quadre sono parti variabili: `src/pages/prodotto/[codice].astro` risponde a `/prodotto/9788832755909` e riceve il codice.                                                                                                                                                                                                  | `src/pages`                                          |
| **Componenti**                 | Pezzi di pagina riusabili (la testata, la scheda di un prodotto…). Si usano come un tag HTML: `<SchedaEvento evento={e} />`. Quello che si passa tra le graffe arriva al componente in `Astro.props`.                                                                                                                                                                                                                           | `src/components`                                     |
| **React** (`.tsx`) e **isole** | React serve per le parti che cambiano mentre la pagina è aperta. In questo sito si usa solo per le **isole**: componenti che Astro manda anche come JavaScript al browser. Nella pagina si riconoscono da `client:load` (si accende subito) o `client:visible` (si accende quando compare sullo schermo). `useState` = un valore che, se cambia, ridisegna l'isola; `useEffect` = codice che parte dopo che l'isola è comparsa. | `src/components/isole`                               |
| **CSS e CSS Modules**          | Lo stile. Nei file `.astro` lo stile sta nel blocco `<style>` e vale solo per quel file. Nelle isole React si usano i file `.module.css`: si importano come `css` e si scrive `className={css.titolo}`. I colori e le misure comuni sono variabili (`var(--lime)`) in `src/stili/variabili.css`. Niente Tailwind (decisione presa).                                                                                             | `src/stili`, `*.module.css`                          |
| **Cloudflare Workers**         | Il "server" del sito: un programma che gira sulla rete di Cloudflare vicino a chi visita. Si configura in `wrangler.jsonc`. **Wrangler** è il programma da riga di comando per provarlo in locale e pubblicarlo.                                                                                                                                                                                                                | `wrangler.jsonc`                                     |
| **D1**                         | Il **database** (tipo SQLite) con uscite, articoli, utenti, prenotazioni, eventi… In locale è simulato nella cartella `.wrangler`.                                                                                                                                                                                                                                                                                              | tabelle in `src/db/schema.ts`                        |
| **Drizzle**                    | Il "traduttore" tra TypeScript e il database: invece di scrivere SQL a mano si scrive per esempio `db().select().from(uscite).where(eq(uscite.visibile, true))` e Drizzle prepara la richiesta. Le tabelle sono descritte una volta sola in `schema.ts`; da lì `npm run db:genera` crea le **migrazioni** (i file SQL in `migrazioni/` che creano o cambiano le tabelle).                                                       | `src/db`, `migrazioni`                               |
| **R2**                         | Lo spazio per i **file**: copertine (`copertine/…`) e foto del profilo (`profili/…`).                                                                                                                                                                                                                                                                                                                                           | usato in `src/pages/file`, `src/lib/foto-profilo.ts` |
| **Better Auth**                | La libreria che gestisce gli **account**: registrazione, accesso con email e password, conferma dell'email, nuova password, sessioni. Salva tutto nel database D1.                                                                                                                                                                                                                                                              | `src/lib/accesso.ts`                                 |
| **Middleware**                 | Codice che gira prima di ogni pagina: guarda chi è connesso e lo mette in `Astro.locals.utente`.                                                                                                                                                                                                                                                                                                                                | `src/middleware.ts`                                  |
| **API** (`src/pages/api`)      | Indirizzi che non restituiscono una pagina ma dati (JSON), usati dalle isole: per esempio "prenota questo titolo". Ogni file esporta funzioni con il nome del metodo: `GET` (leggi), `POST` (crea), `PATCH` (modifica), `DELETE` (cancella). Ognuna controlla prima chi chiede, con `soloCliente` o `soloGestore` (`src/lib/permessi.ts`).                                                                                      | `src/pages/api`                                      |
| **Worker Starshop**            | Un secondo Worker, separato, che ogni notte legge le uscite da Starshop e le scrive nel database. Sta in `../privato/worker-starshop` (fuori da GitHub perché contiene i dettagli dell'API del distributore).                                                                                                                                                                                                                   | `../privato`                                         |
| **Prettier**                   | Mette in ordine la formattazione del codice (spazi, a capo). `npm run formatta`.                                                                                                                                                                                                                                                                                                                                                | `.prettierrc.json`                                   |

## 3. Pagine scritte prima o al momento

- Una pagina con `export const prerender = false` viene **scritta a ogni richiesta** dal Worker: può leggere il
  database e quindi mostra sempre i dati aggiornati (catalogo, schede, home, eventi, account, area gestore).
- Le altre vengono **scritte una volta** quando si costruisce il sito (`npm run build`) e poi servite così come sono
  (per esempio privacy e condizioni).
- `impostaCachePaginaDinamica` (in `src/lib/cache.ts`) permette a Cloudflare di tenere da parte una pagina per
  60 secondi: per questo un cambio del gestore online si vede entro un minuto.

## 4. Dove trovare le cose

```
nuovo-sito/
├─ astro.config.mjs        impostazioni di Astro (Cloudflare, React, indirizzi senza barra finale)
├─ wrangler.jsonc          impostazioni del Worker: database D1, spazio R2, collegamento al Worker Starshop
├─ drizzle.config.ts       dove Drizzle trova le tabelle e dove scrive le migrazioni
├─ migrazioni/             file SQL che creano e cambiano le tabelle (generati, non toccarli a mano)
├─ public/                 file serviti così come sono (caratteri, immagini fisse)
├─ scripts/                programmi da lanciare a mano (importazione da Supabase, generi da AniList)
└─ src/
   ├─ pages/               una pagina per indirizzo; in api/ le interfacce per le isole
   ├─ layouts/Base.astro   lo "scheletro" comune: testata, sfondo, piede
   ├─ components/
   │  ├─ comuni/           testata, piede, sfondo con i pianeti, simboli SVG, percorso
   │  ├─ home/             i blocchi della home
   │  ├─ catalogo/         barra dei filtri, griglia, paginazione delle pagine di categoria
   │  ├─ scheda/           i pezzi della scheda prodotto
   │  ├─ prodotti/         la scheda piccola di un prodotto negli elenchi
   │  ├─ eventi/           la scheda di un evento
   │  └─ isole/            componenti React (interattivi); in gestore/ quelli dell'area gestore
   ├─ db/                  tabelle (schema.ts) e accesso al database (index.ts)
   ├─ lib/                 la "logica": regole e letture dal database, divise per argomento
   │  ├─ prodotti/         catalogo, schede, home, prodotto in evidenza, filtri
   │  └─ gestore/          tutto quello che fa l'area gestore (magazzino, uscite, eventi…)
   ├─ scripts/             JavaScript che gira nel browser per le pagine non-React (filtri, foto profilo)
   ├─ stili/               CSS comune: variabili (colori, misure), base, filtri
   └─ middleware.ts        chi è connesso, prima di ogni pagina
```

Regola pratica: **le pagine e i componenti mostrano, `src/lib` decide**. Se vuoi cambiare una regola (per esempio
quanti giorni un articolo resta "appena arrivato") cerca in `src/lib`; se vuoi cambiare come appare, cerca nel
componente.

## 5. Il viaggio di una pagina, con un esempio

Aprendo `/prodotto/9788832755909`:

1. il **middleware** (`src/middleware.ts`) guarda se c'è una sessione e mette l'utente in `Astro.locals.utente`;
2. Astro esegue la parte tra `---` di `src/pages/prodotto/[codice].astro`, che chiama `trovaProdotto` in
   `src/lib/prodotti/scheda.ts`;
3. `trovaProdotto` cerca il codice nel database con **Drizzle**: prima tra gli articoli del magazzino, poi tra le
   uscite; trasforma la riga del database in un oggetto `Prodotto` (`src/lib/prodotti/conversione.ts`);
4. la pagina passa il prodotto ai componenti di `src/components/scheda/`, che scrivono l'HTML;
5. il browser riceve la pagina; il cuore dei preferiti e il pulsante Prenota si accendono con il loro JavaScript;
6. se si preme **Prenota**, il browser chiama l'**API** `POST /api/prenotazioni`, che controlla l'accesso
   (`soloCliente`), salva la prenotazione nel database e manda l'email.

## 6. Parole che trovi spesso nel codice

- `import … from '…'`: prende qualcosa da un altro file. `export`: rende qualcosa usabile da altri file.
- `async` / `await`: per operazioni che richiedono tempo (leggere il database, chiamare un servizio): `await`
  aspetta il risultato prima di andare avanti. `Promise.all([...])` fa partire più letture insieme.
- `const` = un nome per un valore che non cambia; `let` = un valore che può cambiare.
- `(x) => …`: una funzione scritta in breve. `?.` e `??`: "se c'è" e "altrimenti", per i valori che possono mancare.
- `interface Props { … }`: in un componente, l'elenco di cosa gli si può passare.
- `env` (da `cloudflare:workers`): i collegamenti del Worker definiti in `wrangler.jsonc` (`env.DB` = database,
  `env.FILE` = spazio R2, `env.STARSHOP` = Worker Starshop) e i segreti (password e chiavi, mai scritti nel codice).
- `Response` / `json(...)`: la risposta che un'API manda indietro; il numero è lo **stato**: 200 tutto bene,
  201 creato, 400 dati sbagliati, 401 serve l'accesso, 403 non hai il permesso, 404 non trovato, 409 conflitto
  (per esempio già prenotato).
- `localStorage`: piccolo archivio del browser di chi visita (preferiti e serie seguite sul dispositivo).

## 7. Cose da sapere prima di cambiare il codice

- Le tabelle si cambiano **solo** in `src/db/schema.ts`, poi `npm run db:genera` e `npm run db:locale`.
  Attenzione: se Drizzle genera un `DROP TABLE`, fermarsi (su D1 può cancellare dati collegati).
- I segreti (password Starshop, chiave delle email, segreto degli account) stanno in `.dev.vars` in locale e nei
  segreti di Cloudflare online: mai nel codice né su GitHub.
- Dopo ogni modifica: `npm run formatta`, poi `npm run build` per vedere se ci sono errori, poi prova in locale.
