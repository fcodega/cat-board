# 🐱 Cat Climbing

Web app per il pannello d'arrampicata di casa, in stile MoonBoard: blocchi tracciati sulla foto del pannello,
obiettivi, progetti in apertura, salite, benchmark e statistiche. Si usa dallo smartphone e si aggiunge alla schermata Home come un'app.

- **Costo zero**: sito su GitHub Pages, dati in un Google Sheet, "server" in Google Apps Script.
- **Niente installazioni** per gli amici: basta il link e un PIN.
- **Veloce**: l'app mostra subito i dati salvati sul telefono e si aggiorna da sola in sottofondo;
  le modifiche si vedono all'istante e partono verso il server dopo (anche se sei senza rete).

> **Prova subito senza configurare nulla:** apri l'app con `?mock` in fondo all'indirizzo
> (per esempio `https://TUONOME.github.io/cat-climbing/?mock`). È una demo con dati finti salvati solo nel tuo browser.
> Utenti demo: **Francesco** (admin) PIN `1234`, **Marco** `1111`, **Giulia** `2222`.

---

## Indice

1. [Prepara il database (Google Sheet + Apps Script)](#1-prepara-il-database-google-sheet--apps-script)
2. [Crea gli utenti](#2-crea-gli-utenti)
3. [Pubblica la Web App](#3-pubblica-la-web-app)
4. [Collega il sito al backend](#4-collega-il-sito-al-backend)
5. [Pubblica il sito su GitHub Pages](#5-pubblica-il-sito-su-github-pages)
6. [Aggiungi l'app alla schermata Home](#6-aggiungi-lapp-alla-schermata-home)
7. [Primo utilizzo: mappa le prese](#7-primo-utilizzo-mappa-le-prese)
8. [Come si usa](#8-come-si-usa)
9. [Cambiare la foto del pannello](#9-cambiare-la-foto-del-pannello)
10. [Cambiare le icone](#10-cambiare-le-icone)
11. [Limiti noti](#11-limiti-noti)
12. [Problemi frequenti](#12-problemi-frequenti)
13. [Per chi programma](#13-per-chi-programma)

---

## 1. Prepara il database (Google Sheet + Apps Script)

Il database è il Google Sheet **"Cat Climbing DB"**
([apri](https://docs.google.com/spreadsheets/d/1Bmv0_FYy3sJrJtSZGd7UUjS2cthzi7bde1Krwvo2VI0/edit)).
Usa sempre l'account **proprietario** dello Sheet (un account Google personale, non di lavoro o scuola).

1. Apri lo Sheet e scegli **Estensioni → Apps Script**. Si apre l'editor in una nuova scheda.
2. In alto a sinistra clicca su **"Progetto senza titolo"** e rinominalo **Cat Climbing**.
3. Nel file `Code.gs` cancella tutto quello che c'è e incolla l'intero contenuto del file
   [`apps-script/Code.gs`](apps-script/Code.gs) di questo progetto.
4. Clicca sull'icona del dischetto (**Salva progetto**).
5. Nella barra in alto, nel menu a tendina delle funzioni, scegli **`setup`** e clicca **▶ Esegui**.
6. La prima volta Google chiede l'autorizzazione:
   **Esamina autorizzazioni** → scegli **l'account proprietario dello Sheet** → **Consenti**.
   Se compare *"Google non ha verificato questa app"* clicca **Avanzate** → **Vai a Cat Climbing (non sicuro)**.
   È normale: l'"app" è lo script che hai appena incollato tu, e lavora solo su questo Sheet.
   Se invece compare *"Questa app è bloccata"*, vedi [Problemi frequenti](#12-problemi-frequenti).
7. Torna allo Sheet: ora ci sono le schede `utenti`, `sessioni`, `prese`, `blocchi`, `progetti`, `salite`
   (con le intestazioni in prima riga) e la scheda vuota `Foglio1` è sparita.
   La scheda `progetti` contiene gli **obiettivi** personali (nell'app si chiamano così; la scheda ha tenuto il nome
   di prima). Se un aggiornamento dell'app aggiunge colonne nuove, rilancia `setup`: le aggiunge in fondo.

`setup` si può rilanciare quando vuoi: crea solo ciò che manca e non tocca le schede che contengono dati.
Dalla versione 1.5.0 non serve nemmeno: se dopo un aggiornamento manca una scheda o una colonna, lo script la crea da solo alla prima richiesta.

## 2. Crea gli utenti

1. **Ricarica la pagina dello Sheet**: dopo qualche secondo compare il menu **🐱 Cat Climbing**.
2. **🐱 Cat Climbing → Crea utente…** e rispondi alle tre domande:
   - il **nome** con cui la persona entrerà nell'app (maiuscole/minuscole non contano);
   - un **PIN di 4-6 cifre** (meglio 6, vedi [Limiti noti](#11-limiti-noti));
   - se è **admin** (rispondi *Sì* solo per te).
3. Gli amici puoi crearli così, oppure **dall'app**, anche dal telefono: entra come admin e vai su
   **Profilo → Altro → Utenti → Nuovo utente** (nome e PIN). Subito dopo l'app prepara il messaggio da mandargli
   (link, come installarla su iPhone e Android, nome e PIN): **Invia** apre WhatsApp e le altre app del telefono.
   Da lì cambi anche il PIN di chiunque (**Cambia PIN**) e vedi chi è nello Sheet **senza PIN** (non può entrare
   finché non glielo imposti). Gli utenti creati dall'app non sono mai admin. Massimo consigliato: 15.

Nella scheda `utenti` vedrai il nome, ma il PIN è salvato solo come *hash* con *salt* (non è leggibile).

- **Cambiare un PIN**: **Utenti → Cambia PIN** nell'app, oppure **🐱 Cat Climbing → Cambia PIN di un utente…**
  (l'utente viene scollegato da tutti i telefoni; se cambi il tuo dall'app resti collegato su quel telefono).
- **Togliere un utente**: elimina la sua riga nella scheda `utenti`. Non potrà più usare l'app.
- **Senza menu** (alternativa): nell'editor Apps Script scrivi in fondo
  `function nuovi() { creaUtente('Marco', '123456', false); }`, scegli `nuovi` e premi **▶ Esegui**.

## 3. Pubblica la Web App

1. Nell'editor Apps Script clicca **Esegui il deployment → Nuovo deployment**.
2. Accanto a "Seleziona tipo" clicca l'ingranaggio ⚙ e scegli **App web**.
3. Compila così:
   - **Descrizione**: `Cat Climbing`
   - **Esegui come**: **Me** (il tuo indirizzo)
   - **Chi ha accesso**: **Chiunque** — proprio questa voce, *non* "Chiunque abbia un account Google":
     con quella il sito non riesce a parlare con lo script (Google chiede di accedere e blocca le chiamate).
4. Clicca **Esegui il deployment** (se lo chiede, autorizza di nuovo come al punto 1.6).
5. Copia l'**URL dell'app web**: è lungo e finisce con **`/exec`**.
6. Prova: incolla l'URL nel browser. Deve comparire una riga come
   `{"ok":true,"app":"Cat Climbing","versione":"1.6.0"}`.

> ⚠️ **Se in futuro modifichi `Code.gs`**, salvare non basta: vai su
> **Esegui il deployment → Gestisci deployment**, clicca la **matita** ✏️, in **Versione** scegli
> **Nuova versione** e clicca **Esegui il deployment**. Così l'URL resta lo stesso.
> (Un "Nuovo deployment" invece crea un URL diverso, da rimettere in `config.js`.)

## 4. Collega il sito al backend

Apri il file [`config.js`](config.js) e incolla l'URL tra gli apici:

```js
API_URL: 'https://script.google.com/macros/s/AKfy.../exec',
```

`config.js` è l'unico file da modificare: contiene anche il percorso della foto del pannello.

## 5. Pubblica il sito su GitHub Pages

GitHub Pages è gratuito: serve un account GitHub (gratis) e un repository **pubblico**.

### Strada facile, dal browser

1. Crea un account su [github.com](https://github.com) (se non ce l'hai).
2. In alto a destra **+ → New repository**. Nome: `cat-climbing`. Visibilità: **Public**. Clicca **Create repository**.
3. Nella pagina del repository vuoto clicca il link **uploading an existing file**.
4. Trascina nella pagina **tutto il contenuto** della cartella del progetto
   (file e cartelle: `index.html`, `config.js`, `css`, `js`, `img`, `icons`, ecc.,
   compreso il file `.nojekyll`). Aspetta che finisca il caricamento e clicca **Commit changes**.
5. Vai su **Settings → Pages**. In *Build and deployment* scegli **Source: Deploy from a branch**,
   **Branch: `main`** e cartella **`/ (root)`**, poi **Save**.
6. Dopo 1-2 minuti l'app è online su **`https://TUONOME.github.io/cat-climbing/`**
   (il link esatto compare in cima alla pagina Settings → Pages).

Per aggiornare un file (per esempio `config.js`): aprilo su GitHub, clicca la matita ✏️, modifica e
**Commit changes**; oppure ricaricalo con **Add file → Upload files**. Dopo 1-2 minuti l'app si aggiorna
da sola appena la si apre o torna in primo piano (si ricarica in un attimo). Se in quel momento stai
scrivendo o modificando qualcosa, invece compare *"È disponibile una nuova versione"* con il pulsante **Aggiorna**.
Se cambi la foto del pannello, dai al file un **nome nuovo** (per esempio `pannello-v3.webp`).

### Strada da terminale (se hai git e GitHub CLI)

```bash
git init -b main && git add . && git commit -m "Cat Climbing"
gh repo create cat-climbing --public --source . --push
gh api -X POST repos/{owner}/cat-climbing/pages -f "source[branch]=main" -f "source[path]=/"
```

Il codice è pubblico, ma **i dati no**: stanno nel tuo Google Sheet, che resta privato.
L'URL della Web App in `config.js` è visibile, ma senza nome e PIN non si legge né si scrive nulla.

## 6. Aggiungi l'app alla schermata Home

Manda il link `https://TUONOME.github.io/cat-climbing/` agli amici con il loro nome e PIN.

**iPhone (Safari)** — deve essere Safari:
1. Apri il link.
2. Tocca il pulsante **Condividi** (il quadrato con la freccia in su).
3. Scorri e tocca **Aggiungi alla schermata Home** → **Aggiungi**.
4. Apri Cat Climbing dall'icona del gatto e **accedi lì** (l'app sulla Home ha una memoria separata da Safari).

**Android (Chrome)**:
1. Apri il link.
2. Tocca **⋮** in alto a destra → **Installa app** (o **Aggiungi a schermata Home**) → **Installa**.

Si apre a schermo intero, senza barra del browser. Il login dura 6 mesi su quel telefono.

## 7. Primo utilizzo: mappa le prese

Prima di creare blocchi, l'admin deve dire all'app dove sono le prese sulla foto.

> 📸 **Consiglio**: fai la mappatura **dopo** aver messo la foto vera ([punto 9](#9-cambiare-la-foto-del-pannello)).
> Le posizioni delle prese sono legate alla foto: cambiandola si rimappa da capo e i blocchi già creati
> perdono le loro prese.

1. Accedi come admin → **Profilo → Mappa prese**.
2. **Tocca il centro di ogni presa**: compare un cerchio azzurro. Si salva da solo.
   **Non mappare i piedini della base**: valgono sempre per tutti i blocchi, come sulla MoonBoard.
3. Per **spostare** una presa: toccala (diventa rosa) e trascinala. Per **eliminarla**: toccala e premi **Elimina presa**.
4. **↶ Annulla** torna indietro di un passo. **Azzera** cancella tutta la mappatura (dopo un cambio foto).
5. Allarga con **due dita** per essere precisi sulle prese piccole. Da computer è ancora più comodo:
   apri il sito, zoom con la **rotellina del mouse**, clic per aggiungere.

## 8. Come si usa

- **Blocchi**: la lista con grado, nome, tracciatore, data e numero di salite.
  Il colore sotto il grado dice la fascia: **bianco** fino a 6A, **verde** 6A+–6B+, **giallo** 6C–7A+,
  **rosso** 7B–7C, **nero** da 7C+ (il riquadro diventa tutto nero).
  Badge: **★ B** = benchmark, **✓ Salito** = l'hai salito, **Obiettivo** = è tra i tuoi obiettivi,
  **🚧 In apertura** = progetto non ancora concluso. Il grado **?** vuol dire "da definire".
  Sotto il grado, **≈6C** è il grado medio proposto da chi l'ha salito (se le proposte sono almeno 2;
  per i blocchi senza grado basta una).
  In alto: ricerca per nome, filtri rapidi (*Tutti, Da fare, Obiettivi, Saliti, Benchmark, 🚧 Progetti*) e,
  con l'icona dei cursori, filtri per grado e tracciatore e l'ordinamento (data, grado, salite).
- **Nuovo blocco**: tocca le prese più volte per cambiarne il ruolo:
  🟢 **partenza** → 🔵 **mano** → 🔴 **top** → nessuno.
  Non ci sono prese "solo piede": vale sempre **feet follow hands** (i piedi vanno sulle prese segnate del blocco)
  e in più **tutti i piedini della base**, che valgono sempre e non si segnano.
  Servono 1 o 2 partenze e 1 o 2 top: se manca qualcosa lo dice quando premi **Avanti**.
  Poi nome, grado (scala Font, da 4 a 8C) e note: **nome e grado si possono lasciare vuoti** e decidere dopo.
  La bozza resta salvata se esci a metà.
- **🚧 Progetti** (blocchi in via di apertura): un blocco senza nome o senza grado, oppure con la spunta
  *"È un progetto in via di apertura"*, sta nella sezione **🚧 Progetti** della lista e non tra i blocchi normali.
  Si può comunque provare e segnare come salito. Quando hai deciso tutto, dalla sua pagina premi
  **Concludi il progetto**: si apre una finestrella con nome e grado (se il grado manca parte da quello
  proposto da chi l'ha salito), premi **Concludi** e passa tra i blocchi.
- **Scorrere tra i blocchi**: nella pagina di un blocco fai **swipe a sinistra/destra** (sulla foto non ingrandita
  o sulla parte sotto) per passare al successivo/precedente, nello stesso ordine e con gli stessi filtri della lista.
  In alto ci sono anche le frecce **‹ 3/12 ›** (e da computer i tasti freccia). Il tasto indietro riporta alla lista.
- **Pagina del blocco**: la foto con le prese colorate (zoom con due dita), **Aggiungi agli obiettivi**
  (la tua lista dei blocchi che vuoi chiudere), **Segna salita** (data, **in quanti tentativi** — 1 = flash ⚡ —,
  grado proposto, nota) e **✗ Provato, non chiuso** (quanti tentativi in quella giornata: li vedi solo tu e servono
  a calcolare bene il livello):
  segnare una salita toglie il blocco dagli obiettivi e fa festa con i gatti 😸. Su un benchmark la festa è più
  potente: il gatto con la corona 👑😼 piomba giù e fa tremare la pagina, tra raggi dorati e una pioggia di stelle
  (con "riduci movimento" attivo appare e basta, senza spostamenti). Da quel momento al posto di
  **Segna salita** c'è **✓ Completato**: toccandolo vedi le salite (la tua si cancella con la ✕, se era sbagliata).
  Sotto c'è **🔁 Rifatto**, per segnare le volte che lo rifai: data, **in quanti tentativi** (1, 2, 3, 4, 5 o più:
  dice com'eri in forma quel giorno) e nota. Niente flash né grado: valgono la prima volta. Le ripetizioni
  compaiono nel diario (🔁) ma non cambiano blocchi saliti, grado massimo e grafici.
  In **Dettagli e salite** trovi chi l'ha salito e quando, e i pulsanti **Modifica / Elimina**
  (solo per chi l'ha tracciato e per l'admin). L'admin vede accanto al nome il pulsante **☆ Benchmark**:
  un tocco lo rende benchmark (diventa ★, giallo), un altro tocco lo toglie.
- **Benchmark**: blocchi "ufficiali" scelti dall'admin. Hanno grado fisso e solo l'admin può modificarli o cancellarli.
- **Training**: il tuo allenatore. In alto la **seduta di oggi**, scelta dal piano della settimana (2 sedute:
  Progetti + Ripetizioni, a settimane alterne Sfida; 3: Progetti, Ripetizioni, Sfida; cicli di 4 settimane con
  l'ultima di scarico; 48 ore tra due sedute dure, 72 dai 40 anni; con un infortunio solo ripetizioni facili).
  La seduta: **pre-riscaldamento a terra** (8–10 minuti con le spunte: saltelli, mobilità, elastico, scapole e
  trazioni ai maniglioni del Beastmaker, piegamenti, dita coi piedi a terra; si può saltare), **riscaldamento** a
  gradini sul pannello col **recupero che parte da solo** a ogni ✓ (45 s, 90 s o 150 s secondo quanto il blocco è
  facile per te, 4 minuti dopo l'ultimo; in cima, con +30 s e Salta, suona a zero) e **forma** da 1 a 5, da cui
  l'app consiglia la versione (*in forma*,
  *stanco*: un terzo in meno, *poco esplosivo*: un grado in meno); poi i blocchi della **parte principale** da
  segnare ✓/✗ coi tentativi (nei Progetti, oltre ai blocchi al tuo limite, **tutti i progetti 🚧 in apertura**,
  anche senza grado; nelle Ripetizioni i blocchi del riscaldamento si rifanno solo in fondo, se ne mancano), il
  **recupero** a tempo e, quando
  hai i requisiti, le **dita** (Beastmaker 1000/2000, allena-pinza, pan Güllich) con i tempi già pronti nel Timer.
  In cima alla seduta c'è sempre **💾 Salva** (finché non la salvi non conta nel piano; se oggi ne hai già salvata
  una lo chiede prima); se resta aperta, il giorno dopo si salva da sola.
  Le dita vanno a **blocchi di 16 settimane**, contati dalla prima seduta: 8 di **forza** (sospensioni massime prima
  delle Ripetizioni e della Sfida: serie 3-4-4 nel ciclo, carico dal test all'85% nel primo ciclo e al 90% nel
  secondo, al massimo 2 kg in più alla volta), 4 di **potenza** (pan Güllich prima delle Ripetizioni, mai prima della
  Sfida; sospensioni ridotte a 2 serie), 4 di **resistenza** (ripetute del Beastmaker 2000 in fondo alle Ripetizioni,
  dopo i blocchi); poi il test e si ricomincia. Con 2 sedute a settimana, nella forza, anche prima dei Progetti
  2–3 serie corte di sospensioni, **facoltative**. Al massimo 2 sedute di dita in 7 giorni, 48 ore tra due, 72 dopo
  il pan Güllich. Sotto: il tuo **livello** (grado limite, punteggio stile 8a con 8A = 1000, fasce Volume/Duro/Limite),
  le tue sedute, il **profilo atleta** (età, peso, anni, sedute a settimana, infortuni, obiettivo) e i **test di
  forza**. Tutto è personale: il server manda a ognuno solo i suoi dati, nemmeno l'admin vede quelli degli altri
  nell'app (restano nello Sheet).
- **Livello**: un modello logistico (lo stesso tipo usato per le classifiche degli scacchi) stima insieme il livello
  di ognuno e la difficoltà vera di ogni blocco da tutte le salite, i tentativi e i "provato, non chiuso"; i
  benchmark fanno da metro, le salite vecchie contano meno. Ogni grado in più divide per 3 le quote di chiudere al
  primo tentativo (dalla 1.6.0; prima era 0,7, cioè quote dimezzate, e il limite veniva quasi un grado troppo alto).
  Lo calcola lo script e lo tiene in cache finché i dati non cambiano. Nella lista, **Filtri → Per me** mostra solo i blocchi di una fascia. L'admin, in Profilo → Altro,
  vede i **gradi da rivedere** (blocchi che sembrano più facili o più duri del grado segnato).
- **Schede degli attrezzi** (Training → Schede degli attrezzi, e dentro la seduta): il **Beastmaker 1000 e 2000**
  disegnati con le prese da usare accese, esercizio per esercizio (presa, impugnatura, tempi, recupero, giri, come
  renderlo più facile o più difficile), dai piani di Ned Feehally e dai MaxHangs di Eva López (con la seconda presa a
  3 dita aperte), più due schede che l'app non propone in seduta: gli **Abrahangs** (facoltativi, a casa, prove deboli)
  e le **tirate a un braccio** coi piedi a terra; il **pan Güllich di casa** (file 1–5 ogni 20 cm:
  sinistra 3 cm, listelli corti centrali 2 cm sfalsati di 10 cm, destra 1 cm che non si usa per lanciare) con i
  problemi disegnati mossa per mossa (Gradini, Saltagradini, scale sfalsate, Tocchi, Il massimo, lanci 1-4-5 e 1-2-5,
  Scambi di mano, Botte, Doppio in su; coi piedi 1-3-massimo; sul 2 cm prima tre sedute coi piedi, poi Gradini fini,
  Mezze misure, Cambio in corsa, Il serpente…), sbloccati in base al livello. In seduta: 2 esercizi di riscaldamento
  e 3–4 principali che cambiano di settimana in settimana, 2–3 minuti di recupero (3–5 per i doppi). Niente prese al
  volo in discesa (solo gli scambi, 20 cm, da leggeri) né listelli da 1 cm: le fonti li danno come i più rischiosi.
- **Timer**: un tabata che ognuno imposta come vuole: **lavoro**, **riposo**, **round** e secondi di
  **preparazione** (con − e + o scrivendo il numero; ci sono anche tre combinazioni rapide). Le impostazioni
  restano salvate sul telefono. **Inizia** apre il timer a tutto schermo: fase, round, secondi in grande,
  bip forti negli ultimi 3 secondi e a ogni cambio (suonano **anche col telefono in silenzioso**; il volume è
  quello dei tasti laterali), **Pausa** e **Stop**; lo schermo resta acceso durante il training.
  Con l'interruttore **Mostra un blocco per round nel timer** (spento di base) l'app propone i blocchi da fare,
  intorno a due gradi sotto il tuo massimo (prima quelli che conosci; **Altri** ne propone di diversi), e il
  timer mostra anche il blocco del round con le sue prese.
- **Profilo**, in quattro schede:
  - **Riepilogo**: blocchi saliti, grado massimo, flash, benchmark, giornate, tracciati; un grafico a colonne
    per grado con **fatti / disponibili** (es. 6A 10/15: la parte piena sono quelli fatti) e lo stesso per i benchmark.
  - **Diario**: le giornate in cui hai scalato, raggruppate per mese; tocca una giornata per vedere i blocchi fatti,
    ripetizioni comprese (🔁 con i tentativi).
  - **Obiettivi**: i tuoi obiettivi e i tuoi progetti in apertura.
  - **Altro**: admin (**Utenti**, mappa prese, gradi da rivedere), aggiorna, **Esci**, "Ricaricala da zero".
- **Segna salita**: il grado proposto parte da quello del blocco; cambialo solo se secondo te è diverso.
- **Indicatore in alto a destra**: compare solo quando serve. *"Salvataggio…"* = sta inviando;
  *"N in attesa"* = modifiche ancora da inviare; *"Offline · N in attesa"* = niente rete, riprova da solo
  (oppure toccalo per riprovare subito). Le modifiche in attesa non si perdono chiudendo l'app.

## 9. Cambiare la foto del pannello

1. **Scatta la foto**: frontale e il più possibile dritta, con buona luce, tutto il pannello nell'inquadratura.
   Ritagliala lasciando solo il pannello (va bene l'editor foto del telefono). Formato verticale.
2. **Convertila in WebP** (~250 KB):
   - **senza installare nulla**: apri [`strumenti/converti-foto.html`](strumenti/converti-foto.html)
     con Chrome o Edge (doppio clic sul file), scegli la foto e clicca **Scarica pannello.webp**;
   - **oppure con Python**: `pip install pillow` e poi
     `python strumenti/converti_foto.py foto.jpg -o img/pannello.webp`.
3. Metti `pannello.webp` nella cartella `img/` del sito e in `config.js` scrivi:
   ```js
   FOTO_PANNELLO: 'img/pannello.webp',
   ```
4. Pubblica i due file su GitHub (punto 5).
5. Nell'app, da admin: **Profilo → Mappa prese → Azzera** e rimappa le prese sulla foto nuova.

Se i cerchi delle prese sono troppo grandi o piccoli per la tua foto, cambia `RAGGIO_PRESA` in `config.js`
(è in percentuale della larghezza della foto; 2.6 di partenza).

## 10. Cambiare le icone

Le icone (gatto 🐱 su sfondo blu notte) sono in `icons/`. Per cambiare il colore di sfondo:

- apri [`strumenti/genera-icone.html`](strumenti/genera-icone.html) con Chrome o Edge, scegli il colore,
  clicca **Scarica tutte le icone** e sostituisci i file in `icons/`;
- oppure, con Node.js installato: `node dev/genera-icone.mjs "#7c3aed"`.

Poi metti lo stesso colore in `manifest.json` (`theme_color` e `background_color`) e in `index.html`
(`<meta name="theme-color">`). Sui telefoni l'icona cambia dopo aver rimosso e riaggiunto l'app alla Home.

## 11. Limiti noti

**Sicurezza del PIN**
- Un PIN di 4 cifre ha 10.000 combinazioni, uno di 6 ne ha 1.000.000. Contro chi prova a indovinarlo
  dall'app ci sono due blocchi: dopo **5 PIN sbagliati** quel nome resta bloccato **15 minuti**, e dopo
  **20 PIN sbagliati in totale** (su qualsiasi nome) si bloccano per 15 minuti tutti i nuovi accessi.
  Su un singolo nome restano ≈ 480 tentativi al giorno: con 4 cifre un attaccante ostinato potrebbe
  indovinarlo in qualche settimana, con 6 cifre servirebbero anni. **Usate PIN di 6 cifre**.
- Gli stessi blocchi si possono usare per dare fastidio: chi sbaglia apposta il PIN di Marco gli impedisce
  di accedere per 15 minuti (o a tutti, superando il tetto totale). I telefoni già collegati continuano a funzionare.
- Nello Sheet il PIN è salvato come SHA-256 con salt. Per un PIN così corto questo **non** protegge se qualcuno
  riesce a leggere lo Sheet: lo si ricava in pochi secondi provando tutte le combinazioni.
  **Non condividere lo Sheet** e chiedi agli amici di **non usare PIN che usano altrove** (banca, telefono).
- Il login resta valido 6 mesi sul telefono (token salvato nel browser): chi ha in mano il telefono sbloccato
  è dentro. "Esci" dal profilo o "Cambia PIN" (in Utenti o nel menu dello Sheet) lo scollegano. Nella scheda `sessioni`
  c'è solo l'hash del token, quindi chi legge lo Sheet non può usarlo per entrare.
- L'URL della Web App è pubblico (sta in `config.js`): chiunque può tentare un login, ma non vedere i dati senza PIN.
- La Web App gira con il tuo account ("Esegui come: Me") ma chiede il permesso **solo su questo Sheet**
  (`/** @OnlyCurrentDoc */` in cima a `Code.gs`), non su tutti i tuoi Fogli Google. Per questo lo script
  deve essere creato da dentro lo Sheet (Estensioni → Apps Script): uno script separato non funzionerebbe.

**Quote e prestazioni di Google Apps Script** (account Gmail gratuito; i valori possono cambiare,
vedi la [pagina ufficiale delle quote](https://developers.google.com/apps-script/guides/services/quotas))
- Ogni chiamata impiega di solito 1-2 secondi, a volte 3-5 dopo un periodo di inattività. L'app non te lo fa
  pesare (cache e scritture ottimistiche), ma il login e il primissimo caricamento aspettano il server.
- Massimo circa **30 esecuzioni contemporanee** per utente e **6 minuti** per esecuzione: con 15 amici
  e richieste da pochi secondi siamo molto lontani da questi limiti.
- Uno Sheet può contenere al massimo 10 milioni di celle: anni di salite.
- Ogni apertura dell'app scarica tutti i dati (blocchi, salite, prese, utenti). Con qualche migliaio di salite
  restano poche centinaia di KB; se un giorno diventasse lento si può paginare.

**Altri limiti**
- Non è in tempo reale: le modifiche degli altri arrivano all'apertura dell'app, quando torna in primo piano,
  ogni 2 minuti mentre la usi, o con il pulsante ↻ della lista.
- Se due persone modificano **lo stesso** blocco quasi insieme, vince l'ultima modifica.
- Se il server rifiuta una modifica fatta offline (per esempio il blocco nel frattempo è stato cancellato),
  compare un avviso e la modifica viene scartata.
- Le salite e i progetti cancellati vengono rimossi dallo Sheet; i blocchi cancellati restano nella scheda
  `blocchi` con `eliminato = TRUE` (cancellazione "soft", recuperabile a mano rimettendo `FALSE`).
- Su iPhone l'app aggiunta alla Home ha una memoria separata da Safari: bisogna accedere di nuovo lì.
- Senza rete si possono consultare i dati già scaricati e fare modifiche, che partono al ritorno della rete.
  Il login e il primo avvio invece richiedono la rete.

## 12. Problemi frequenti

| Problema | Soluzione |
|---|---|
| "Backend non ancora configurato" | Manca `API_URL` in `config.js` (punto 4). |
| "Risposta non valida dal server" o "Server non raggiungibile" al login (con la rete che funziona) | La Web App non è pubblicata con **Chi ha accesso: Chiunque** (per esempio è su "Chiunque abbia un account Google"), oppure l'URL non finisce con `/exec`. Correggi da **Esegui il deployment → Gestisci deployment → ✏️** (l'URL resta uguale). |
| *"Questa app è bloccata"* quando autorizzi lo script | Controlla tre cose: 1) stai usando l'account **proprietario dello Sheet**; 2) è un account personale (gli account di lavoro o scuola spesso bloccano gli script); 3) in cima a `Code.gs` c'è `/** @OnlyCurrentDoc */` (versione aggiornata del file). |
| "Manca la scheda …: esegui setup()" | Esegui `setup` dall'editor Apps Script (punto 1.5). |
| Ho modificato `Code.gs` ma non cambia nulla | Serve una **Nuova versione** del deployment (riquadro ⚠️ al punto 3). |
| Il sito non si aggiorna dopo aver caricato file nuovi | Aspetta 1-2 minuti (GitHub Pages), poi chiudi del tutto l'app e riaprila: si aggiorna da sola (o compare "Nuova versione disponibile" → **Aggiorna**). |
| Vedo la foto vecchia con le prese nuove (o al contrario) | È l'app che sta ancora usando i file vecchi: chiudila del tutto e riaprila. |
| Resta la scritta "Caricamento…" e l'app non parte | Di solito si ripara da sola entro 10 secondi (svuota i file salvati e si ricarica). Se no: chiudila del tutto e riaprila. Se l'app parte ma si comporta in modo strano: **Profilo → Ricaricala da zero** (resti collegato, non perdi nulla). |
| "Offline · N in attesa" che non sparisce | Controlla la rete e tocca l'indicatore. Se compare un errore del server, guarda **Esecuzioni** nell'editor Apps Script. |
| Non vedo il menu 🐱 Cat Climbing nello Sheet | Ricarica la pagina dello Sheet e aspetta qualche secondo. |
| Ho perso il PIN da admin | Menu **🐱 Cat Climbing → Cambia PIN di un utente…** |

Per vedere gli errori del backend: editor Apps Script → menu a sinistra **Esecuzioni**.

## 13. Per chi programma

### Struttura

```
index.html            pagina unica dell'app (dialog nativi per salita, dettagli blocco, filtri)
config.js             URL backend, foto del pannello, raggio dei cerchi
manifest.json, sw.js  PWA: installazione e service worker (stale-while-revalidate)
css/app.css           stile (mobile-first, tema scuro)
js/app.js             router (#/...), barra in alto, indicatore di sincronizzazione
js/dati.js            cache locale + coda di scritture ottimistiche + sincronizzazione con retry
js/api.js             fetch verso Apps Script (POST text/plain: niente preflight CORS)
js/logica.js          regole pure: gradi Font, validazione, aggiornamenti ottimistici, filtri, statistiche
js/pannello.js        foto + cerchi SVG, pinch-zoom/pan/rotellina con Pointer Events (nessuna libreria)
js/ui.js              escape HTML, date, toast, dialog
js/viste/*.js         login, lista, blocco, editor, mappa, profilo
apps-script/Code.gs   backend (incollare nell'editor Apps Script); appsscript.json per chi usa clasp
img/                  foto del pannello (ora il segnaposto)
icons/                icone PNG generate da strumenti/genera-icone.html
strumenti/            generatore di icone, convertitori della foto in WebP
dev/                  finto Apps Script, backend demo (?mock), server locale, test end-to-end, generatori
test/                 test automatici (node --test)
```

Nessuna libreria esterna e nessun build: i file si pubblicano così come sono.

### Come funziona la sincronizzazione

`stato visibile = ultima risposta del server + operazioni ancora in coda`.
Ogni modifica viene applicata subito in locale (`applicaOp` in `js/logica.js`) e accodata in `localStorage`.
La coda parte in una sola richiesta `batch` che restituisce anche tutti i dati aggiornati (`getAll`).
Gli ID di blocchi, salite e prese sono generati dal telefono e il server è **idempotente**
(ripetere un'operazione già eseguita non crea doppioni), quindi i retry dopo un errore di rete sono sicuri.

### API del backend

Un solo endpoint `doPost`, corpo JSON con `action`:
`login`, `logout`, `getAll`, `batch`, `createBlock`, `updateBlock`, `deleteBlock`, `toggleProject`
(con `attivo: true/false`, idempotente), `logSend` (con `tipo` prima/ripetizione e `tentativi` 1-5), `deleteSend`,
`logAttempt`/`deleteAttempt` (provato, non chiuso), `saveProfile`, `logTest`/`deleteTest`, `logSession`/`deleteSession`
(dati personali: ognuno legge e cancella solo i suoi), `saveHolds` (sostituisce tutta la mappatura),
`setBenchmark`; solo per l'admin e fuori dal `batch` (il PIN non entra nella coda offline) `createUser`
(`nome`, `pin`: mai admin) e `setPin` (`utente_id`, `pin`). Risposte `{ ok: true, ... }` oppure `{ ok: false, codice, errore }`;
`codice: "TOKEN_NON_VALIDO"` riporta l'app al login. Permessi verificati lato server.

### Provare in locale

Serve Node.js 22 o più recente.

```bash
node dev/server.mjs        # poi apri http://localhost:8080/?mock
npm test                   # il vero Code.gs su un finto Sheet + la logica del frontend
npm run e2e                # test end-to-end con Edge/Chrome headless in emulazione smartphone
```

La demo `?mock` esegue **il vero `apps-script/Code.gs`** nel browser, sopra un finto Sheet
(`dev/gas-shim.js`) salvato in `localStorage`, con ritardi simili ad Apps Script e la possibilità di simulare
l'assenza di rete (Profilo → Strumenti demo). Il finto Sheet imita anche le conversioni automatiche di Google
(numeri, date, booleani) e le formule, per scovare i bug che si vedrebbero solo in produzione.

La foto segnaposto e le coordinate delle sue prese si rigenerano con `python dev/genera_segnaposto.py`.
