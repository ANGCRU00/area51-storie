/* Tutte le richieste dell'accesso (registrazione, login, uscita, conferma email, nuova password) vanno a Better Auth.
   [...percorso] nel nome del file = questo file risponde a qualunque indirizzo che inizia con /api/accesso/.
   ALL = qualunque metodo (GET, POST…). */
import type { APIRoute } from 'astro';
import { servizioAccesso } from '../../../lib/accesso';

export const prerender = false;

export const ALL: APIRoute = ({ request }) => servizioAccesso().handler(request);
