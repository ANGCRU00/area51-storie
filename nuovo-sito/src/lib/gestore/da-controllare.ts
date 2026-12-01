/* Aiuto per il gestore: uscite che sembrano nella categoria sbagliata (Starshop a volte sbaglia, per esempio un
   fumetto messo tra i giochi di ruolo). È solo un suggerimento: decide il gestore con la tendina "Categoria".
   Una categoria già scelta dal gestore non viene più segnalata. */
import { sql } from 'drizzle-orm';
import { uscite } from '../../db';

export const MOTIVI_DA_CONTROLLARE = ['fumetto_tra_giochi', 'gioco_tra_fumetti'] as const;
export type MotivoDaControllare = (typeof MOTIVI_DA_CONTROLLARE)[number];

const PAROLE_DA_FUMETTO = ['%VOL.%', '%VOL %', '%VOLUME%'];
const PAROLE_DA_GIOCO = [
  '%CARD GAME%',
  '%TCG%',
  '%BOOSTER%',
  '%DECK%',
  '%MAZZO%',
  '%BUSTIN%',
  '%SLEEVE%',
  '%GIOCO DI CARTE%',
  '%GIOCO DA TAVOLO%',
  '%GIOCO DI RUOLO%',
];

const titoloCon = (parole: string[]) =>
  sql.join(
    parole.map((p) => sql`${uscite.titolo} LIKE ${p}`),
    sql` OR `,
  );

/** Il motivo per cui un'uscita va controllata, o null se sembra a posto. Si usa sia per l'avviso sia per il filtro. */
export const motivoDaControllare = sql<MotivoDaControllare | null>`CASE
  WHEN ${uscite.categoriaFissata} = 1 THEN NULL
  WHEN ${uscite.categoria} IN ('giochi', 'tcg') AND (${titoloCon(PAROLE_DA_FUMETTO)})
    AND NOT (${titoloCon(PAROLE_DA_GIOCO)}) THEN 'fumetto_tra_giochi'
  WHEN ${uscite.categoria} IN ('manga', 'fumetti') AND (${titoloCon(PAROLE_DA_GIOCO)}) THEN 'gioco_tra_fumetti'
  ELSE NULL END`;
