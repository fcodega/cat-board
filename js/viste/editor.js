import * as dati from '../dati.js';
import { Pannello } from '../pannello.js';
import {
  contaTipi, prossimoTipo, erroriPrese, erroriBlocco, nuovoId, puoModificare, tipoPresa, MAX_PARTENZE, MAX_TOP,
  versioneAlmeno, VERSIONE_NOME_GRADO_FACOLTATIVI, inApertura,
} from '../logica.js';
import { $, impostaHeader, apriModulo, conferma, toast } from '../ui.js';

const CONFIG = self.CATBOARD_CONFIG;
const K_BOZZA = 'cb.bozza';

function leggiBozza() {
  try { return JSON.parse(localStorage.getItem(K_BOZZA)); } catch (e) { return null; }
}
function scriviBozza(v) {
  try {
    if (v) localStorage.setItem(K_BOZZA, JSON.stringify(v));
    else localStorage.removeItem(K_BOZZA);
  } catch (e) { /* niente */ }
}

export function monta(main, [id]) {
  const modifica = !!id;
  impostaHeader({ titolo: modifica ? 'Modifica blocco' : 'Nuovo blocco', indietro: modifica ? `#/blocco/${id}` : '#/blocchi' });
  let costruito = null;

  function messaggio(testo, link = '') {
    main.classList.remove('piena');
    main.innerHTML = `<div class="messaggio"><p>${testo}</p>${link}</div>`;
  }

  function prova() {
    if (costruito) return;
    const me = dati.getMe();
    const stato = dati.getStato();
    if (!dati.haDati()) { messaggio('Caricamento…'); return; }
    if (!stato.prese.length) {
      messaggio(me.admin ? 'Prima di creare blocchi devi mappare le prese sulla foto.' : 'L\'admin non ha ancora mappato le prese del pannello.',
        me.admin ? '<a class="btn primario" href="#/mappa">Mappa le prese</a>' : '');
      return;
    }
    let iniziale;
    const mappate = new Set(stato.prese.map((p) => p.id));
    if (modifica) {
      const b = dati.getDerivato().perId.get(id);
      if (!b) { messaggio('Questo blocco non esiste più.', '<a class="btn" href="#/blocchi">Torna alla lista</a>'); return; }
      if (!puoModificare(b, me)) {
        messaggio(b.benchmark ? 'È un benchmark: solo l\'admin può modificarlo.' : 'Puoi modificare solo i blocchi tracciati da te.',
          `<a class="btn" href="#/blocco/${b.id}">Torna al blocco</a>`);
        return;
      }
      const tolte = b.prese.filter((p) => !mappate.has(p.id)).length;
      if (tolte) toast(`${tolte} prese non più mappate sono state tolte dal blocco.`, { durata: 5000 });
      iniziale = {
        selezione: b.prese.filter((p) => mappate.has(p.id)).map((p) => [p.id, p.tipo]),
        campi: { nome: b.nome, grado: b.grado, note: b.note, in_apertura: b.in_apertura === true },
      };
    } else {
      const bozza = leggiBozza();
      iniziale = {
        selezione: bozza ? bozza.selezione.filter(([pid]) => mappate.has(pid)).map(([pid, t]) => [pid, tipoPresa(t)]) : [],
        campi: bozza ? bozza.campi : { nome: '', grado: '', note: '', in_apertura: false },
      };
    }
    costruito = costruisci(iniziale);
  }

  function costruisci({ selezione: sel0, campi: campi0 }) {
    const selezione = new Map(sel0);
    let campi = { ...campi0 };
    main.classList.add('piena');
    main.innerHTML = `
      <div class="pannello-wrap"><div id="pannello"></div></div>
      <div class="barra-editor">
        <div class="contatori" id="contatori" aria-live="polite"></div>
        <p class="suggerimento">Tocca una presa più volte: <b style="color:var(--c-partenza)">partenza</b> →
          <b style="color:var(--c-mano)">mano</b> → <b style="color:var(--c-top)">top</b> → nessuna.
          Piedi: le prese segnate e tutti i piedini della base (non vanno segnati).</p>
        <div class="barra-editor-azioni">
          <button type="button" class="btn" id="svuota">Svuota</button>
          <button type="button" class="btn primario" id="avanti">Avanti</button>
        </div>
      </div>`;

    const lista = () => [...selezione].map(([pid, tipo]) => ({ id: pid, tipo }));
    const salvaBozza = () => { if (!modifica) scriviBozza({ selezione: [...selezione], campi }); };

    function aggiornaContatori() {
      const c = contaTipi(lista());
      $('#contatori', main).innerHTML = `
        <span style="--c: var(--c-partenza)" class="${c.partenza < 1 ? 'ko' : ''}">Partenza ${c.partenza}/${MAX_PARTENZE}</span>
        <span style="--c: var(--c-mano)">Mani ${c.mano}</span>
        <span style="--c: var(--c-top)" class="${c.top < 1 ? 'ko' : ''}">Top ${c.top}/${MAX_TOP}</span>`;
      $('#svuota', main).disabled = selezione.size === 0;
    }

    const pannello = new Pannello($('#pannello', main), {
      src: CONFIG.FOTO_PANNELLO,
      raggio: CONFIG.RAGGIO_PRESA,
      modalita: 'modifica',
      onTapPresa(pid) {
        // Niente avvisi mentre si tocca: i contatori sotto bastano, gli errori arrivano su "Avanti"
        const nuovo = prossimoTipo(selezione.get(pid) || null, contaTipi(lista()));
        if (nuovo) selezione.set(pid, nuovo);
        else selezione.delete(pid);
        pannello.setStati(new Map(selezione));
        aggiornaContatori();
        salvaBozza();
      },
    });
    let firmaPrese = JSON.stringify(dati.getStato().prese);
    pannello.setPrese(dati.getStato().prese);
    pannello.setStati(new Map(selezione));
    aggiornaContatori();

    $('#svuota', main).addEventListener('click', async () => {
      if (selezione.size > 3 && !(await conferma({ titolo: 'Togliere tutte le prese selezionate?', ok: 'Svuota', pericolo: true }))) return;
      selezione.clear();
      pannello.setStati(new Map());
      aggiornaContatori();
      salvaBozza();
    });

    $('#avanti', main).addEventListener('click', async () => {
      const errori = erroriPrese(lista());
      if (errori.length) {
        toast(errori.join(' '), { tipo: 'errore', durata: 4500 });
        return;
      }
      // Nome e grado si possono decidere dopo, se lo script nello Sheet è aggiornato (versione 1.2.0)
      const facoltativi = versioneAlmeno(dati.getStato().versione, VERSIONE_NOME_GRADO_FACOLTATIVI);
      const { azione, valori } = await apriModulo($('#dlg-blocco'), {
        valori: campi,
        prepara: (form) => {
          form.elements.nome.required = !facoltativi;
          form.elements.grado.required = !facoltativi;
          form.elements.grado.options[0].textContent = facoltativi ? 'Da definire' : 'Scegli il grado…';
          form.querySelector('[data-campo=nota-server]').hidden = facoltativi;
          // Progetto in via di apertura: si può scegliere; senza nome o grado lo è per forza
          const spunta = form.elements.in_apertura;
          spunta.closest('label').hidden = !facoltativi;
          let scelta = spunta.checked; // quello che ha scelto l'utente, quando può scegliere
          const aggiornaSpunta = (e) => {
            // Il tocco sulla spunta arriva prima come "input": la scelta va presa da lì, subito
            if (e && e.target === spunta && !spunta.disabled) scelta = spunta.checked;
            const mancaNome = !form.elements.nome.value.trim();
            const mancaGrado = !form.elements.grado.value;
            const manca = mancaNome || mancaGrado;
            spunta.disabled = manca;
            spunta.checked = manca || scelta;
            // Spunta bloccata: si dice perché, se no sembra rotta
            const nota = form.querySelector('[data-campo=nota-apertura]');
            nota.hidden = !manca || !facoltativi;
            const cosa = mancaNome && mancaGrado ? 'il nome e il grado' : mancaNome ? 'il nome' : 'il grado';
            const fai = [mancaNome && 'scrivi il nome', mancaGrado && 'scegli il grado'].filter(Boolean).join(' e ');
            nota.textContent = `Manca ${cosa}: finché manca resta tra i 🚧 Progetti. Per concluderlo ${fai}, poi togli la spunta.`;
          };
          form.oninput = aggiornaSpunta;
          form.onchange = aggiornaSpunta;
          aggiornaSpunta();
        },
        valida: (v) => erroriBlocco({ ...v, prese: lista() }, { nomeGradoFacoltativi: facoltativi }),
      });
      campi = { nome: valori.nome, grado: valori.grado, note: valori.note, in_apertura: valori.in_apertura === true };
      salvaBozza();
      if (azione !== 'ok') return;
      const blocco = {
        id: modifica ? id : nuovoId('b'),
        nome: campi.nome.trim(),
        grado: campi.grado,
        note: campi.note.trim(),
        prese: lista(),
        in_apertura: facoltativi && campi.in_apertura,
      };
      const progetto = facoltativi && inApertura(blocco);
      dati.esegui(modifica ? 'updateBlock' : 'createBlock', { blocco });
      if (!modifica) scriviBozza(null);
      location.replace(`#/blocco/${blocco.id}`);
      toast(progetto ? 'Salvato tra i 🚧 Progetti' : modifica ? 'Blocco aggiornato' : 'Blocco creato 🎉', { tipo: 'ok' });
    });

    return {
      pannello,
      aggiorna() {
        // Se nel frattempo l'admin ha cambiato la mappatura, si aggiornano i cerchi.
        const prese = dati.getStato().prese;
        const firma = JSON.stringify(prese);
        if (firma === firmaPrese) return;
        firmaPrese = firma;
        const ids = new Set(prese.map((p) => p.id));
        for (const pid of [...selezione.keys()]) if (!ids.has(pid)) selezione.delete(pid);
        pannello.setPrese(prese);
        pannello.setStati(new Map(selezione));
        aggiornaContatori();
      },
    };
  }

  prova();
  return {
    aggiorna() {
      if (costruito) costruito.aggiorna();
      else prova();
    },
    smonta() {
      if (costruito) costruito.pannello.distruggi();
    },
  };
}
