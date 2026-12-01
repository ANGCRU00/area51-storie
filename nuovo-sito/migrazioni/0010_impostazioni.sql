CREATE TABLE `impostazioni` (
	`chiave` text PRIMARY KEY NOT NULL,
	`valore` text NOT NULL,
	`aggiornata_il` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL
);
