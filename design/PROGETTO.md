# Gestiquot — progetto

8 dic 2026 · @paolo

## Obiettivo e principi

Gestiquot è una piattaforma multi-tenant per agenzie e broker assicurativi: una versione più semplice di CBnet, con meno pagine, meno campi per scheda e una grafica diversa.

- Stack invariato: Vite, React, TypeScript, shadcn/ui, TanStack Query e Supabase (Postgres, Auth, Storage, Edge Functions). Lovable non si usa.
- Tutto in italiano: interfaccia, tabelle, colonne, messaggi.
- L'isolamento tra agenzie lo garantisce il database (RLS), non l'interfaccia.
- Una sola tabella dei ruoli, per evitare la doppia fonte profiles / user_roles di CBnet.
- Lezione da CBnet: alcune sue policy (per esempio titoli_storni) permettono la lettura a qualsiasi utente autenticato. In Gestiquot ogni policy filtra per agenzia_id.
- Fonte di ispirazione: repo pbaldassare/consulbrokers, ultimo commit letto 7d01141 del 23/11/2026.

## Livelli e ruoli

Ci sono due livelli separati: la piattaforma (solo il super-admin) e l'agenzia. Ogni tabella dell'agenzia ha un campo agenzia_id, ricavato dall'utente che ha fatto il login e mai passato dall'interfaccia.

| Ruolo | Livello | Cosa può fare |
|---|---|---|
| Super-admin | Piattaforma | Crea le agenzie, le attiva e disattiva, vede le statistiche aggregate |
| Admin agenzia | Agenzia | Gestisce utenti e tutto l'archivio dell'agenzia |
| Ufficio | Agenzia | Operatività quotidiana su tutto l'archivio dell'agenzia |
| Produttore | Agenzia | Vede solo i propri clienti e le proprie polizze |

**Gestione agenzie (super-admin).** Creazione con nome, partita IVA, email e primo admin. Disattivazione con blocco totale: nessun utente dell'agenzia può accedere, i dati restano intatti e basta riattivarla. Il blocco è applicato anche dalle regole del database, così una sessione già aperta perde l'accesso ai dati.

**Statistiche (super-admin).** Per agenzia: utenti, clienti, polizze, sinistri, premi totali, ultimo accesso, saldo e consumi del wallet IA. Solo numeri aggregati, non i dati di dettaglio.

**Dati propri di ogni agenzia.** Compagnie, percentuali per ramo e classi dei clienti. Alla creazione l'agenzia parte con una dotazione di default (per esempio le classi Top, Standard, Da sviluppare).

## Barra laterale e pagine

Ogni voce ha una lista con ricerca e filtri e una scheda di dettaglio su una pagina dedicata (i moduli di modifica si aprono in un pannello laterale).

| Sezione | Pagina | Contenuto minimo |
|---|---|---|
| Portafoglio | Polizze | Polizza, quietanze e movimenti (sezione dedicata) |
| Portafoglio | Sinistri | Numero, polizza collegata, date di accadimento e denuncia, tipo, stato, riserva e liquidato, timeline, documenti |
| Anagrafiche | Clienti | Tipo (privato, azienda, ente), nome o ragione sociale, codice fiscale e partita IVA, contatti, indirizzo, produttore di riferimento |
| Anagrafiche | Classificazione clienti | Classi modificabili con nome, colore e regola (manuale o automatica per premio o numero di polizze), riepilogo per classe |
| Anagrafiche | Compagnie | Ragione sociale, codice, partita IVA, contatti, percentuali di provvigione per ramo |
| Provvigioni | Produttori | Percentuale per produttore, maturato per periodo, stato (da pagare, pagata), esportazione Excel |
| Provvigioni | Compagnie | Percentuale per compagnia e ramo, provvigioni attese contro incassate |
| Contabilità | Movimenti bancari | Caricamento e ricongiungimento (sezione dedicata) |
| Sistema | Utenti | Nome, email, ruolo, attivo |

La percentuale di provvigione dipende dalla compagnia e dal ramo.

## Polizze e movimenti

**Fonte dei dati.** Polizze, quietanze, movimenti e provvigioni arrivano dal gestionale di preventivazione di Paolo tramite API. Gestiquot li riceve, li collega all'agenzia e li mostra; non genera le quietanze e non calcola le provvigioni. Quanto segue vale come modello dei dati e delle schermate, non come logica da costruire.

La scheda polizza contiene: numero, cliente, compagnia, ramo, produttore, decorrenza e scadenza, premio lordo e netto, frazionamento, stato (attiva, scaduta, annullata). Da decidere: provvigione sulla singola polizza, tipo (nuova o rinnovo), note, numero di allegati.

Sopra la polizza si gestiscono quietanze e movimenti. In CBnet sono la parte più pesante; in Gestiquot restano solo quelli richiesti.

| Movimento | Cosa fa | Ispirazione in CBnet |
|---|---|---|
| Quietanze | Rate generate dal frazionamento, ognuna con periodo di garanzia, premio e stato | quietanzePlan.ts, quietanze.ts |
| Sostituzioni | Una polizza ne sostituisce un'altra e la estingue, con collegamento tra le due | tabella titoli_sostituzioni |
| Sospensioni | Alla data di sospensione si congelano le quietanze (periodi, premi, stati) per poterle ripristinare alla riattivazione | sospensioneQuietanze.ts |
| Storni | Data, causale, motivo, importo rimborsato, indicazione se era già incassata, collegamento al titolo di storno | tabella titoli_storni |

Regola di CBnet da valutare: la riga della polizza è la prima rata incassabile, e le quietanze si generano solo per le rate successive. Evita il frontespizio senza premio, ma va confermata per Gestiquot.

Fuori dalla prima versione: regolazioni, appendici, compensazioni e la messa a cassa completa.

## Caricamento massivo con IA

**Decisione.** I dati possono arrivare da più canali, e Gestiquot li accetta tutti. Il canale principale è l'API del gestionale di Paolo.

| Canale | Fonte | Note |
|---|---|---|
| API | Gestionale di preventivazione di Paolo | Principale e continuo. Ogni record porta l'identificativo dell'agenzia e il proprio identificativo esterno |
| Excel e CSV | File con colonne definite per tipo di dato | Per migrazioni e caricamenti una tantum |
| IA | PDF e documenti sciolti | Estrazione dei dati con anteprima, come descritto sotto |

Tutti i canali passano dallo stesso percorso: i dati entrano in un'area di appoggio, vengono validati e abbinati, e solo dopo si scrivono nelle tabelle vere. Regole comuni:

- Nessun duplicato: ogni record ha un identificativo esterno. Se arriva di nuovo, si aggiorna invece di crearne un altro.
- Agenzia sempre certa: l'API usa una chiave per agenzia, e l'agenzia non si legge mai dal contenuto del file.
- Lotti tracciati: ogni caricamento ha un registro (fonte, data, righe scritte, scartate, in errore) e un lotto si può annullare.
- Senso di marcia: per ora i dati vanno dal gestionale a Gestiquot, in un solo verso.

Si caricano uno o più file (Excel, CSV, PDF) e l'IA li trasforma in polizze, quietanze e movimenti (sostituzioni, sospensioni, storni), senza inserimento a mano.

1. Caricamento dei file, con scelta del tipo di dato.
2. Estrazione con IA e abbinamento a clienti, compagnie, rami e produttori dell'agenzia.
3. Anteprima riga per riga con errori, duplicati e righe non abbinate da correggere.
4. Conferma: inserimento del lotto, con registro di cosa è stato scritto.
5. Annullamento del lotto, se qualcosa è sbagliato.

Regole: niente viene scritto prima dell'anteprima, ogni lotto ha un identificativo, e ogni elaborazione scala dal wallet IA.

Ispirazione in CBnet: le funzioni import-portafoglio, import-rinnovi, analisi-documenti-multipli, parse-polizza-completa e sinistriImportExcel.ts. Differenza: l'abbinamento avviene solo dentro l'agenzia di chi carica, mai tra agenzie.

## Movimenti bancari

Si importano gli estratti conto della banca e si collegano ai clienti e alle polizze. CBnet li gestisce in due pagine, che Gestiquot riprende.

- Caricamento: importazione da PDF, CSV o XLSX. I movimenti entrano con stato importato; l'ordinante viene ripulito da IBAN, CRO, TRN e coda della causale (movimentiBancari.ts).
- Ricongiungimento: abbinamento dei movimenti a cliente e polizze, con proposta automatica tramite confronto dei nomi e IA (ai-match-movimenti-bancari, match-bank-rows). Un movimento può coprire più polizze.
- Stati: importato, abbinato, ricongiunto, contabilizzato.
- Dati: movimenti, incroci e relazione movimento-polizze (come movimenti_bancari, incroci_bancari, movimenti_polizze), tutti con agenzia_id.

Da decidere: se il ricongiungimento incide sullo stato della quietanza (incassata) o resta solo un abbinamento contabile.

## Generazione PDF

Gestiquot genera in PDF i documenti di presentazione da inviare a compagnie, produttori e clienti. Ogni agenzia usa i propri dati e il proprio logo.

| Destinatario | Documento | Ispirazione in CBnet |
|---|---|---|
| Cliente | Informativa precontrattuale, estratto conto cliente | precontrattuale-pdf.ts, ec-cliente-pdf.ts |
| Compagnia | Rimessa, estratto conto agenzia | rimessa-pdf.ts, ec-agenzia-pdf.ts |
| Produttore | Estratto conto provvigioni | ec-produttore-pdf.ts |

In CBnet i PDF si costruiscono con pdf-lib nel browser, più una funzione genera-pdf-template per i modelli. Per Gestiquot propongo la generazione lato server con modelli per agenzia, e il file salvato nello storage collegato alla scheda, in una cartella separata per agenzia.

Da definire: l'elenco esatto dei documenti di presentazione, perché la tabella sopra è solo una prima ipotesi ricavata dalla repo.

## Intelligenza artificiale

Tre funzioni collegate. Il fornitore dell'IA, i prezzi e la ricarica del wallet verranno definiti più avanti: nel progetto si prepara solo la struttura.

**Scansione documenti.** Si carica un file (polizza PDF, carta d'identità, codice fiscale, patente) e l'IA estrae i dati e precompila la scheda. L'utente controlla e conferma prima di salvare. Il documento originale resta archiviato e collegato. Si parte da polizze e documenti d'identità (CBnet: parse-polizza-completa, extract-document-data, componente AiDocumentScanner).

**Wallet prepagato.** Ogni agenzia ha un saldo. Ogni operazione IA scala un importo. Si salva ogni ricarica e ogni consumo (operazione, data, importo), e il saldo è la somma dei movimenti. A saldo zero le funzioni IA si bloccano e il resto della piattaforma continua a funzionare. Il super-admin vede saldi e consumi e può accreditare importi a mano.

**Assistente.** Una chat che risponde su polizze, scadenze e documenti dell'agenzia (CBnet: ai-assistant, chiedi-mie-polizze, chiedi-polizza-cga). Vede solo i dati dell'agenzia di chi chiede e, per un produttore, solo i suoi clienti. È il punto in cui un errore di isolamento farebbe trapelare dati tra agenzie, quindi va testato con cura.

**Dati personali.** Carte d'identità e polizze sono dati sensibili. Servono il consenso dell'agenzia nei termini d'uso, un archivio accessibile solo per agenzia e una regola sulla durata di conservazione dei file originali.

## Decisioni prese e domande aperte

### Decisioni
- Stack invariato, senza Lovable.
- Multi-tenant fin dall'inizio, con super-admin a livello piattaforma.
- Agenzia disattivata: blocco totale dell'accesso, dati conservati.
- Percentuale di provvigione per compagnia e ramo. Polizze, quietanze e provvigioni arrivano via API dal gestionale di preventivazione.
- Fornitore IA, prezzi a consumo e ricarica del wallet: rimandati.
- Stile grafico e colori: quelli degli screenshot in `design/riferimenti/` (vedi `DESIGN.md` nella radice). Deciso l'8/12/2026.
- I produttori sono utenti Gestiquot (ruolo `produttore`), con la loro percentuale di provvigione. Vedono solo i propri clienti, polizze, quietanze, sinistri e provvigioni.
- Scheda polizza: tipo (nuova o rinnovo) e note. Nessuna provvigione sulla singola polizza: vale la percentuale per compagnia e ramo. Allegati rimandati.
- Regola «la polizza è la prima rata incassabile»: non adottata.
- Elenco dei rami unico per tutta la piattaforma.
- Inviti: niente email automatiche (l'autenticazione è condivisa con Consulbrokers). Si genera un link di attivazione da inoltrare a mano.
- Le voci di menu si chiamano «Provvigioni produttori» e «Provvigioni compagnie».
- I produttori hanno un'anagrafica propria (menu «Produttori»): l'account è facoltativo e si collega da solo quando l'invito usa la stessa email.
- «Panoramica» è la pagina iniziale dell'agenzia; «Statistiche» mostra al super-admin solo conteggi per agenzia.
- Assistenza: il super-admin può entrare in un'agenzia e vederla come il suo admin («Entra come»); ogni ingresso è registrato.

### Da decidere
- [ ] Allegati della polizza: uno o più.
- [ ] Elenco dei PDF di presentazione per compagnie, produttori e clienti.
- [ ] Ricongiungimento bancario: se cambia lo stato della quietanza.
- [ ] Conservazione dei file originali (carte d'identità, polizze) dopo l'estrazione IA.
