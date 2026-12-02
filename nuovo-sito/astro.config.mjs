// Nuovo sito della Fumetteria Area 51: Astro (pagine) + React (isole) pubblicato sui Workers di Cloudflare.
// Le pagine sono preparate alla pubblicazione (statiche) salvo quelle con `export const prerender = false`,
// che girano sul Worker a ogni richiesta e possono leggere D1 e R2.
// (Guida per chi non conosce le tecnologie: GUIDA-AL-CODICE.md)
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  // niente sessioni di Astro (il login sarà Better Auth, fase 5) e immagini ottimizzate alla costruzione:
  // così non servono uno spazio KV né il servizio Cloudflare Images
  // "adattatore": trasforma il sito in un Worker di Cloudflare
  adapter: cloudflare({ imageService: 'compile' }),
  session: false,
  // permette di usare componenti React (le "isole" interattive, in src/components/isole)
  integrations: [react()],
  // indirizzi senza barra finale: /negozio, /privacy (le pagine diventano negozio.html, privacy.html)
  trailingSlash: 'never',
  build: { format: 'file' },
});
