import * as dati from '../dati.js';
import { Pannello } from '../pannello.js';
import { nuovoId } from '../logica.js';
import { $, impostaHeader, conferma, toast } from '../ui.js';

const CONFIG = self.CATBOARD_CONFIG;
const arrotonda = (v) => Math.round(v * 100) / 100;

/** Mappatura delle prese (solo admin). Le modifiche si salvano da sole. */
export function monta(main) {
  impostaHeader({ titolo: 'Mappa prese', indietro: '#/profilo' });
  let costruito = null;

  function prova() {
    if (costruito) return;
    const me = dati.getMe();
    if (!me.admin) {
      main.innerHTML = '<div class="messaggio"><p>Solo l\'admin può mappare le prese.</p><a class="btn" href="#/blocchi">Torna ai blocchi</a></div>';
      return;
    }
    // Senza i dati del server non si parte: salvare una mappatura vuota cancellerebbe quella vera.
    if (!dati.haDati()) {
      main.innerHTML = '<p class="caricamento">Caricamento della mappatura…</p>';
      return;
    }
    costruito = costruisci();
  }

  function costruisci() {
    let lavoro = dati.getStato().prese.map((p) => ({ ...p }));
    let selezionata = null;
    const storia = [];
    let timer = 0;

    main.classList.add('piena');
    main.innerHTML = `
      <div class="pannello-wrap"><div id="pannello"></div></div>
      <div class="barra-editor">
        <p class="suggerimento" id="suggerimento" aria-live="polite"></p>
        <div class="barra-editor-azioni">
          <button type="button" class="btn" id="annulla">↶ Annulla</button>
          <button type="button" class="btn pericolo" id="elimina">Elimina presa</button>
          <button type="button" class="btn pericolo" id="azzera">Azzera</button>
        </div>
      </div>`;

    const salva = () => {
      clearTimeout(timer);
      timer = 0;
      dati.esegui('saveHolds', { prese: lavoro.map((p) => ({ id: p.id, x: arrotonda(p.x), y: arrotonda(p.y) })) });
    };
    const memorizza = () => {
      storia.push(lavoro.map((p) => ({ ...p })));
      if (storia.length > 100) storia.shift();
    };
    function aggiornaBarra() {
      impostaHeader({ titolo: `Mappa prese (${lavoro.length})`, indietro: '#/profilo' });
      $('#annulla', main).disabled = storia.length === 0;
      $('#elimina', main).disabled = !selezionata;
      $('#azzera', main).disabled = lavoro.length === 0;
      $('#suggerimento', main).textContent = selezionata
        ? 'Presa selezionata: trascinala per spostarla, oppure eliminala. Tocca altrove per deselezionare.'
        : 'Tocca il centro di ogni presa per aggiungerla (i piedini della base no: valgono sempre). Tocca un cerchio per selezionarlo. Due dita per ingrandire. Si salva da solo.';
    }
    function cambiato({ subito = false } = {}) {
      pannello.setPrese(lavoro);
      pannello.setSelezionata(selezionata);
      aggiornaBarra();
      clearTimeout(timer);
      if (subito) salva();
      else timer = setTimeout(salva, 700);
    }
    function seleziona(pid) {
      selezionata = pid;
      pannello.setSelezionata(pid);
      aggiornaBarra();
    }

    const pannello = new Pannello($('#pannello', main), {
      src: CONFIG.FOTO_PANNELLO,
      raggio: CONFIG.RAGGIO_PRESA,
      modalita: 'mappa',
      onTapVuoto(x, y) {
        if (selezionata) { seleziona(null); return; }
        memorizza();
        lavoro.push({ id: nuovoId('p'), x: arrotonda(x), y: arrotonda(y) });
        cambiato();
      },
      onTapPresa(pid) {
        seleziona(selezionata === pid ? null : pid);
      },
      onFineTrascina(pid, x, y) {
        memorizza();
        lavoro = lavoro.map((p) => (p.id === pid ? { ...p, x: arrotonda(x), y: arrotonda(y) } : p));
        cambiato();
      },
    });
    pannello.setPrese(lavoro);
    aggiornaBarra();

    $('#annulla', main).addEventListener('click', () => {
      if (!storia.length) return;
      lavoro = storia.pop();
      if (!lavoro.some((p) => p.id === selezionata)) selezionata = null;
      cambiato();
    });

    $('#elimina', main).addEventListener('click', async () => {
      if (!selezionata) return;
      const usata = dati.getDerivato().blocchi.filter((b) => b.prese.some((p) => p.id === selezionata)).length;
      if (usata && !(await conferma({
        titolo: 'Eliminare questa presa?',
        testo: `È usata in ${usata} ${usata === 1 ? 'blocco' : 'blocchi'}: lì non comparirà più.`,
        ok: 'Elimina',
        pericolo: true,
      }))) return;
      memorizza();
      lavoro = lavoro.filter((p) => p.id !== selezionata);
      selezionata = null;
      cambiato();
    });

    $('#azzera', main).addEventListener('click', async () => {
      const nBlocchi = dati.getDerivato().blocchi.length;
      const ok = await conferma({
        titolo: 'Azzerare tutta la mappatura?',
        testo: `Verranno tolte tutte le ${lavoro.length} prese mappate. Serve dopo aver cambiato la foto del pannello.`
          + (nBlocchi ? ` I ${nBlocchi} blocchi esistenti perderanno le loro prese.` : ''),
        ok: 'Azzera',
        pericolo: true,
      });
      if (!ok) return;
      memorizza();
      lavoro = [];
      selezionata = null;
      cambiato({ subito: true });
      toast('Mappatura azzerata. Puoi annullare con ↶.', { durata: 4000 });
    });

    return {
      smonta() {
        if (timer) salva(); // non perdere l'ultima modifica uscendo
        pannello.distruggi();
      },
    };
  }

  prova();
  return {
    aggiorna() { if (!costruito) prova(); },
    smonta() { if (costruito) costruito.smonta(); },
  };
}
