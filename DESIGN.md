---
name: Gestiquot
description: Gestionale multi-agenzia per agenzie e broker assicurativi
colors:
  primary: "hsl(221 83% 53%)"
  primary-foreground: "hsl(0 0% 100%)"
  ink: "hsl(222 47% 11%)"
  ink-muted: "hsl(215 16% 47%)"
  page: "hsl(210 33% 98%)"
  card: "hsl(0 0% 100%)"
  rail: "hsl(214 33% 93%)"
  rail-active: "hsl(214 32% 86%)"
  border: "hsl(214 32% 91%)"
  input-border: "hsl(214 32% 86%)"
  muted-surface: "hsl(214 32% 95%)"
  success: "hsl(152 69% 31%)"
  warning: "hsl(38 92% 50%)"
  destructive: "hsl(0 72% 51%)"
typography:
  headline:
    fontFamily: "Lexend, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "Lexend, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.3
  subtitle:
    fontFamily: "Lexend, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "Lexend, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  caption:
    fontFamily: "Lexend, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Lexend, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.12em"
  code:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 500
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 20px"
  button-outline:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 16px"
  input:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 12px"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.xl}"
    padding: "20px 24px"
  rail-item:
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    size: "40px"
  rail-item-active:
    backgroundColor: "{colors.rail-active}"
    textColor: "{colors.ink}"
  badge:
    rounded: "{rounded.full}"
    padding: "2px 10px"
    typography: "{typography.label}"
---

# Design System: Gestiquot

Riferimento visivo vincolante: gli screenshot in `design/riferimenti/` (solo in locale, contengono dati reali, mai nella repo). I token qui sotto sono la fonte di verità; nel codice vivono in `src/index.css` (variabili HSL) e `tailwind.config.ts`.

## Overview

**Creative North Star: "Il fascicolo chiaro"**

Ogni schermata è un fascicolo che si legge al primo sguardo. Un'operatrice d'ufficio al PC e un produttore al telefono devono capire subito chi è il cliente, cosa c'è in sospeso e cosa fare dopo. Lo stile è da strumento di lavoro: sfondo quasi bianco, card bianche con bordo sottile, molta aria, e il colore riservato a due cose sole, l'azione (blu) e lo stato (badge).

La gerarchia la fanno la tipografia e le etichette: titoli in grassetto, etichette di sezione in maiuscolo spaziato, dati importanti (targhe, codici, importi) messi in evidenza come oggetti. Niente decorazione: nessun gradiente, nessuna illustrazione, nessuna ombra marcata.

**Key Characteristics:**
- Sidebar a icone stretta e chiara; si allarga con le etichette dal pulsante ☰.
- Header bianco con ricerca globale («Cerca targa, nome o CF»).
- Testata di pagina in card: titolo grande con una corta sottolineatura blu, azioni a destra.
- Stati sempre come badge a pillola con bordo e fondo tenue.
- Densità da gestionale, ma righe alte e leggibili.

## Colors

Neutri freddi grigio-azzurri, un solo accento blu, colori di stato solo nei badge.

### Primary
- **Blu azione** (`hsl(221 83% 53%)`): bottone primario («+ Nuovo …»), link, voce attiva delle tab, sottolineatura dei titoli, anello di focus. Mai come sfondo di grandi superfici.

### Neutral
- **Inchiostro** (`hsl(222 47% 11%)`): testo principale e titoli.
- **Inchiostro tenue** (`hsl(215 16% 47%)`): testi secondari, metadati, segnaposto. Deve restare ≥ 4.5:1 sul bianco.
- **Pagina** (`hsl(210 33% 98%)`): sfondo dell'area contenuti.
- **Card** (`#fff`): card, header, input, tabelle.
- **Binario** (`hsl(214 33% 93%)`) e **Binario attivo** (`hsl(214 32% 86%)`): sidebar e sua voce selezionata.
- **Bordo** (`hsl(214 32% 91%)`): bordi di card, divisori di riga; **Bordo campo** (`hsl(214 32% 86%)`) per gli input.
- **Superficie tenue** (`hsl(214 32% 95%)`): intestazioni di tabella, contenitore delle tab a pillola.

### Stato (solo badge e indicatori)
- **Verde** (`hsl(152 69% 31%)`): «Nella norma», attivo, incassato.
- **Arancio** (`hsl(38 92% 50%)`): da fare, in attesa, contatori di cose da gestire.
- **Rosso** (`hsl(0 72% 51%)`): problema, disattivata, azioni distruttive («Disabilita»).

### Named Rules
**La regola del blu che agisce.** Il blu indica solo ciò che si può cliccare o ciò che è selezionato. Un testo blu che non fa nulla è un errore.

**La regola dello stato in pillola.** Uno stato non è mai solo un colore: è sempre una pillola con testo, così si legge anche senza distinguere i colori.

## Typography

**Font:** Lexend (fallback system-ui), per tutto.
**Mono:** JetBrains Mono, solo per codici, targhe, codici fiscali e identificativi.

**Character:** geometrica, larga e molto leggibile: adatta a lunghe giornate davanti a liste e schede.

### Hierarchy
- **Headline** (700, 26px, 1.2): titolo di pagina nella testata.
- **Title** (600, 17px, 1.3): titolo delle card e delle sezioni.
- **Subtitle** (600, 15px, 1.3): nome dell'elemento in una card o riga di lista (agenzia, cliente).
- **Body** (400, 14px, 1.5): testo di riga, campi, descrizioni.
- **Caption** (400, 12px, 1.4): metadati sotto un nome (email, P.IVA, date), ruolo nell'header.
- **Label** (600, 11px, 0.12em, MAIUSCOLO): etichette di sezione e di campo, intestazioni di colonna.
- **Code** (500, 13px, mono): targhe, CF, P.IVA, numeri di polizza.

## Layout

- Struttura: sidebar a icone (64px chiusa, 240px aperta) + colonna con header alto 64px e contenuto.
- Contenuto: padding 32px su desktop, 16px su mobile; card impilate con 24–32px di spazio tra loro.
- Le pagine sono liste con ricerca e filtri; la scheda di dettaglio si apre in un pannello laterale.
- Griglie di card: 4 colonne su desktop largo, 2 su tablet, 1 su telefono.
- Mobile (< 768px): la sidebar sparisce e il ☰ apre il menu a scomparsa; le tabelle diventano liste di righe.

## Elevation & Depth

Piatto. La profondità la danno il bordo sottile e lo stacco tra pagina e card bianca, non le ombre. Le ombre si usano solo per ciò che galleggia (pannello laterale, menu, finestre di dialogo).

## Shapes

Angoli morbidi ma non tondi: 8px per bottoni e campi, 12px per le card, pillola piena per badge e contatori. Avatar circolari con iniziali.

## Components

- **Testata di pagina** (`PageHeader`): card bianca, titolo Headline, sottolineatura blu 48×3px; a destra ricerca, «Filtri» (bottone bianco con bordo) e bottone primario.
- **Bottone primario**: blu pieno, testo bianco, icona «+» a sinistra quando crea.
- **Bottone secondario**: bianco con bordo, testo inchiostro; versione distruttiva con bordo e testo rosso.
- **Campo**: bianco, bordo campo, 40px di altezza, icona a sinistra per la ricerca; al focus bordo blu.
- **Badge di stato**: pillola, bordo e fondo tenue del colore di stato, testo pieno.
- **Contatore**: cerchietto arancio tenue con numero, accanto al titolo di una card.
- **Tabella**: intestazioni Label su superficie tenue, righe alte separate da bordo, avatar con iniziali per le persone.
- **Targa**: mono in maiuscolo dentro un riquadro bianco con bande blu ai lati.
- **Tab**: pillole dentro un contenitore su superficie tenue; tab attiva bianca con testo blu.

## Do's and Don'ts

**Do**
- Usare etichette in italiano, brevi e concrete.
- Mettere in evidenza come oggetti i dati che l'utente cerca (targa, CF, importo).
- Mostrare stati vuoti con una frase utile («Nessuna richiesta da implementare»).
- Garantire WCAG 2.2 AA: contrasti, focus visibile, uso da tastiera, aree di tocco ≥ 44px su mobile.

**Don't**
- Copiare il logo o il marchio degli screenshot di riferimento.
- Usare gradienti, illustrazioni, ombre marcate o colori fuori palette.
- Usare il colore come unico segnale di stato.
- Inserire dati reali in esempi, demo o screenshot nella repo.
