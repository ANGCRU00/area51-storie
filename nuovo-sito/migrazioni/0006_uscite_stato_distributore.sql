-- Stato dell'uscita presso Starshop, scritto dalla sincronizzazione notturna (null = non si sa).
-- Scritta a mano: Drizzle ricreava la tabella copiando una colonna che non c'era ancora.
ALTER TABLE `uscite` ADD `stato_distributore` text CHECK (`stato_distributore` IS NULL OR `stato_distributore` IN ('ordinabile', 'non_ordinabile', 'esaurito', 'ritirato'));
