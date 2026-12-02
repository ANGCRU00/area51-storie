/* File di soli tipi per TypeScript: dice che in Astro.locals (vedi src/middleware.ts) c'è `utente`,
   l'utente connesso o null. Non contiene codice che gira. */
declare namespace App {
  interface Locals {
    utente: import('./lib/accesso').UtenteConnesso | null;
  }
}
