CREATE TABLE `movimenti` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`articolo_id` text NOT NULL,
	`tipo` text NOT NULL,
	`copie_prima` integer NOT NULL,
	`copie_dopo` integer NOT NULL,
	`stato_prima` text NOT NULL,
	`arrivo_prima` text,
	`annullato` integer DEFAULT false NOT NULL,
	`creato_il` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`articolo_id`) REFERENCES `articoli`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `movimenti_articolo` ON `movimenti` (`articolo_id`,`id`);--> statement-breakpoint
CREATE INDEX `movimenti_data` ON `movimenti` (`creato_il`);--> statement-breakpoint
ALTER TABLE `articoli` ADD `copie` integer DEFAULT 0 NOT NULL;