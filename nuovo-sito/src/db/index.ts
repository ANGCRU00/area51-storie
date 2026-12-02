/* Accesso al database dal codice del sito (pagine con prerender = false e interfacce /api).
   `env.DB` è il database D1 dichiarato in wrangler.jsonc; Drizzle lo "avvolge" così le richieste si scrivono in
   TypeScript (es. db().select().from(uscite)) invece che in SQL. Si usa sempre db() dentro una funzione. */
import { drizzle } from 'drizzle-orm/d1';
import { env } from 'cloudflare:workers';
import * as schema from './schema';

export const db = () => drizzle(env.DB, { schema });
// chi importa da '../db' trova anche tutte le tabelle e i tipi di schema.ts
export * from './schema';
