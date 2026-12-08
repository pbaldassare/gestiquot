# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Due pubblici con lo stesso peso:
- **Ufficio d'agenzia** (admin agenzia, ufficio): lavora tutto il giorno al PC su schermi grandi; liste, ricerca, schede di dettaglio, riconciliazioni.
- **Produttori**: consultano dal telefono, spesso fuori ufficio, solo i propri clienti e le proprie polizze.

Più il **super-admin** di piattaforma (Paolo), che crea e disattiva le agenzie e vede statistiche aggregate.

## Product Purpose

Gestionale multi-tenant per agenzie e broker assicurativi: portafoglio (polizze, quietanze, sinistri), anagrafiche (clienti, classi, compagnie), provvigioni, movimenti bancari, utenti. Successo = un'agenzia lavora il proprio archivio ogni giorno senza inserire a mano ciò che arriva già dal preventivatore.

## Positioning

- **Più semplice** di CBnet: meno pagine, meno campi per scheda, si impara in poco.
- **Dati già pronti**: polizze, quietanze, movimenti e provvigioni arrivano via API dal gestionale di preventivazione di Paolo; Gestiquot li riceve e li mostra, non li calcola.
- **Multi-agenzia**: una piattaforma per molte agenzie, ognuna isolata dalle altre a livello di database.

## Operating Context

Ogni pagina è una lista con ricerca e filtri, con la scheda di dettaglio in un pannello laterale. Lavoro su dati assicurativi italiani: codici fiscali, partite IVA, targhe, rami, frazionamenti, quietanze, estratti conto. Caricamenti massivi (API, Excel/CSV, PDF con IA) passano sempre da anteprima e conferma. Documento di progetto completo: `design/PROGETTO.md`.

## Capabilities and Constraints

- Stack: Vite, React, TypeScript, shadcn/ui, Tailwind, TanStack Query, Supabase (schema `gestiquot`, progetto condiviso con Consulbrokers). Niente Lovable.
- Tutto in italiano: interfaccia, tabelle, colonne, messaggi.
- Ruoli: super-admin, admin agenzia, ufficio, produttore. Isolamento garantito dalla RLS.
- Decisioni aperte: vedi la sezione «Da decidere» di `design/PROGETTO.md`.

## Brand Commitments

- Nome: **Gestiquot**. Nessun logo definitivo (per ora il monogramma «GQ»).
- Riferimento visivo vincolante scelto dall'utente: gli screenshot in `design/riferimenti/` (solo locali, contengono dati reali). Il loro marchio e il loro logo non vanno copiati.

## Evidence on Hand

Nessun dato reale nella repo (è pubblica). Esempi, dati demo e schermate devono usare dati inventati e verosimili; non inventare clienti, agenzie o numeri presentati come reali.

## Product Principles

1. Semplice prima di completo: se un campo non serve tutti i giorni, non sta nella scheda.
2. Ciò che arriva dall'API si mostra, non si ricalcola.
3. L'agenzia non vede mai dati di un'altra, e il produttore solo i propri.
4. Niente viene scritto senza anteprima e conferma.
5. Il telefono del produttore conta quanto lo schermo dell'ufficio.

## Accessibility & Inclusion

WCAG 2.2 AA: contrasti, uso completo da tastiera, etichette per lettori di schermo, aree di tocco adeguate su mobile.
