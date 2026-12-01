CREATE TABLE `eventi` (
	`id` text PRIMARY KEY NOT NULL,
	`titolo` text NOT NULL,
	`linea` text NOT NULL,
	`gioco` text,
	`tipo` text,
	`data` text NOT NULL,
	`ora` text NOT NULL,
	`quota` real,
	`posti` integer,
	`formato` text,
	`premi` text,
	`descrizione` text,
	`pubblicato` integer DEFAULT false NOT NULL,
	`creato_il` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`aggiornato_il` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	CONSTRAINT "eventi_linea_valida" CHECK("eventi"."linea" IN ('carte', 'serate', 'ruolo'))
);
--> statement-breakpoint
CREATE INDEX `eventi_data` ON `eventi` (`data`);--> statement-breakpoint
CREATE TABLE `iscrizioni` (
	`id` text PRIMARY KEY NOT NULL,
	`evento_id` text NOT NULL,
	`utente_id` text NOT NULL,
	`stato` text DEFAULT 'iscritto' NOT NULL,
	`creata_il` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`aggiornata_il` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`evento_id`) REFERENCES `eventi`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`utente_id`) REFERENCES `utenti`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `iscrizioni_evento` ON `iscrizioni` (`evento_id`,`stato`);--> statement-breakpoint
CREATE INDEX `iscrizioni_utente` ON `iscrizioni` (`utente_id`);