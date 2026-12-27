import * as dati from '../dati.js';
import { Pannello, direzioneSwipe } from '../pannello.js';
import {
  nuovoId, oggiISO, puoModificare, filtraBlocchi, FILTRI_DEFAULT, versioneAlmeno, VERSIONE_TENTATIVI, testoTentativi,
  VERSIONE_TRAINING, NOMI_FASCE,
} from '../logica.js';
import {
  $, esc, formattaData, classeGrado, impostaHeader, apriModulo, conferma, toast, ICONE, testoGrado, nomeBlocco, festeggia,
} from '../ui.js';
import { ordineBlocchi } from './lista.js';

const CONFIG = self.CATBOARD_CONFIG;

// Animazione direzionale con View Transitions e tipi; dove mancano si cambia blocco senza animazione.
const transizioniConTipi = () => typeof document.startViewTransition === 'function'
  && typeof ViewTransition !== 'undefined' && 'types' in ViewTransition.prototype;

const LEGENDA = `<p class="legenda">
  <span style="--c: var(--c-partenza)">Partenza</span><span style="--c: var(--c-mano)">Mano</span>
  <span style="--c: var(--c-top)">Top</span><em>piedi: prese segnate + piedini della base</em></p>`;

export function monta(main, [idIniziale]) {
  let id = idIniziale;
  main.classList.add('piena');
  main.innerHTML = `
    <div class="pannello-wrap"><div id="pannello"></div></div>
    <section class="pannello-info" id="info"></section>`;
  const pannello = new Pannello($('#pannello', main), {
    src: CONFIG.FOTO_PANNELLO, raggio: CONFIG.RAGGIO_PRESA, modalita: 'vista',
    onSwipe: (direzione) => scorri(direzione),
  });
  const info = $('#info', main);
  const azioniHeader = $('#azioni-header');
  let firmaPrese = '';

  /* ---------- Swipe tra i blocchi ---------- */

  // Si scorre nell'ordine della lista (stessi filtri), fissato all'apertura così non cambia sotto le dita.
  // Se il blocco non è in lista (per esempio aperto dal profilo) si usano tutti i blocchi.
  function calcolaSequenza() {
    const ids = ordineBlocchi();
    return ids.includes(id) ? ids : filtraBlocchi(dati.getDerivato().blocchi, FILTRI_DEFAULT).map((b) => b.id);
  }
  let sequenza = calcolaSequenza();

  function posizione() {
    const esiste = dati.getDerivato().perId;
    const ids = sequenza.filter((x) => x === id || esiste.has(x));
    const i = ids.indexOf(id);
    return {
      i, n: ids.length, prec: i > 0 ? ids[i - 1] : null, succ: i >= 0 && i < ids.length - 1 ? ids[i + 1] : null,
    };
  }

  function scorri(direzione) {
    if (!sequenza.includes(id)) sequenza = calcolaSequenza();
    const pos = posizione();
    const nuovo = direzione === 'avanti' ? pos.succ : pos.prec;
    if (!nuovo) {
      if (pos.n > 1) toast(direzione === 'avanti' ? 'È l\'ultimo blocco della lista.' : 'È il primo blocco della lista.', { durata: 1500 });
      return;
    }
    const cambia = () => {
      id = nuovo;
      // replaceState non fa ripartire il router: la foto resta caricata e "indietro" torna alla lista
      history.replaceState(history.state, '', `#/blocco/${id}`);
      info.classList.remove('aperto');
      info.scrollTop = 0;
      pannello.reimposta();
      render();
    };
    if (transizioniConTipi()) document.startViewTransition({ update: cambia, types: [direzione] });
    else cambia();
  }

  azioniHeader.onclick = (e) => {
    const b = e.target.closest('[data-scorri]');
    if (b && !b.disabled) scorri(b.dataset.scorri);
  };

  function tasti(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) return;
    if (e.key === 'ArrowRight') scorri('avanti');
    else if (e.key === 'ArrowLeft') scorri('indietro');
    else return;
    e.preventDefault();
  }
  document.addEventListener('keydown', tasti);

  // Swipe anche sulla parte sotto la foto (che scorre in verticale: touch-action pan-y nel CSS)
  let tocco = null;
  let swipeAlle = 0;
  info.addEventListener('pointerdown', (e) => {
    tocco = e.pointerType === 'mouse' || !e.isPrimary ? null : { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  info.addEventListener('pointercancel', () => { tocco = null; });
  info.addEventListener('pointerup', (e) => {
    if (!tocco) return;
    const dir = direzioneSwipe(e.clientX - tocco.x, e.clientY - tocco.y, performance.now() - tocco.t);
    tocco = null;
    if (!dir) return;
    swipeAlle = performance.now();
    scorri(dir);
  });
  // Il dito che ha fatto lo swipe partendo da un pulsante non deve anche premerlo
  info.addEventListener('click', (e) => {
    if (performance.now() - swipeAlle < 400) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  function htmlScorri() {
    const pos = posizione();
    if (pos.i < 0 || pos.n < 2) return '';
    return `<div class="naviga-blocchi" role="group" aria-label="Scorri i blocchi">
      <button type="button" class="btn-icona" data-scorri="indietro" aria-label="Blocco precedente" ${pos.prec ? '' : 'disabled'}>${ICONE.indietro}</button>
      <span class="pos-blocco" aria-label="Blocco ${pos.i + 1} di ${pos.n}">${pos.i + 1}/${pos.n}</span>
      <button type="button" class="btn-icona" data-scorri="avanti" aria-label="Blocco successivo" ${pos.succ ? '' : 'disabled'}>${ICONE.avanti}</button>
    </div>`;
  }

  function htmlSalite(b, me, utenti) {
    if (!b.salite.length) return '<p class="testo-tenue">Nessuno ancora. Sarai il primo?</p>';
    return `<ul class="elenco-salite">${b.salite.map((s) => {
      const mia = s.utente_id === me.id;
      const chi = (utenti.get(s.utente_id) || {}).nome || 'Ex utente';
      return `<li>
        <div>
          <span class="chi">${esc(chi)}${mia ? ' (tu)' : ''}</span>
          <span class="voce-meta"> · ${formattaData(s.data)}</span>
          ${s.flash ? ' <span class="badge flash">⚡ Flash</span>' : ''}
          ${s.ripetizione ? ` <span class="badge rifatto">🔁 ${esc(testoTentativi(s.tentativi) || 'Rifatto')}</span>` : ''}
          ${s.grado_proposto ? ` <span class="badge" title="Grado proposto">${esc(s.grado_proposto)}</span>` : ''}
          ${s.nota ? `<p class="nota-salita">${esc(s.nota)}</p>` : ''}
        </div>
        ${mia || me.admin ? `<button type="button" class="btn-icona" data-azione="cancella-salita" data-id="${esc(s.id)}"
          aria-label="Cancella la salita di ${esc(chi)} del ${formattaData(s.data)}">${ICONE.x}</button>` : ''}
      </li>`;
    }).join('')}</ul>`;
  }

  function render() {
    const der = dati.getDerivato();
    const me = dati.getMe();
    const b = der.perId.get(id);
    impostaHeader({ titolo: b ? nomeBlocco(b) : 'Blocco', indietro: '#/blocchi', azioni: b ? htmlScorri() : '' });
    if (!b) {
      info.innerHTML = `<div class="messaggio"><p>${dati.haDati() ? 'Questo blocco non esiste più.' : 'Caricamento…'}</p>
        <a class="btn" href="#/blocchi">Torna alla lista</a></div>`;
      pannello.setStati(new Map());
      return;
    }
    const prese = dati.getStato().prese;
    const firma = JSON.stringify([prese, b.prese]);
    if (firma !== firmaPrese) {
      firmaPrese = firma;
      pannello.setPrese(prese);
      pannello.setStati(new Map(b.prese.map((p) => [p.id, p.tipo])));
    }
    const aperto = info.classList.contains('aperto');
    const modificabile = puoModificare(b, me);
    const training = versioneAlmeno(dati.getStato().versione, VERSIONE_TRAINING);
    info.innerHTML = `
      <div class="info-testa${me.admin ? ' con-bench' : ''}">
        <span class="grado grande ${classeGrado(b.grado)}">${esc(testoGrado(b))}</span>
        <div>
          <h2>${b.benchmark ? '<span class="badge bench">★ Benchmark</span>' : ''}<span class="${b.nome ? '' : 'senza-nome'}">${esc(nomeBlocco(b))}</span></h2>
          <p class="voce-meta">di ${esc(b.nomeTracciatore)} · ${formattaData(b.creato_il)} · ${b.nSalite} ${b.nSalite === 1 ? 'salita' : 'salite'}${b.salitoDaMe ? ' · <b>✓ salito da te</b>' : ''}${b.fascia ? ` · per te: <span class="fascia ${b.fascia}">${NOMI_FASCE[b.fascia].toLowerCase()}</span>` : ''}</p>
          ${b.gradoProposto ? `<p class="proposto">Grado proposto: ≈ ${esc(b.gradoProposto.grado)} (${b.gradoProposto.n} ${b.gradoProposto.n === 1 ? 'voto' : 'voti'})</p>` : ''}
          ${!b.grado && !b.gradoProposto ? '<p class="proposto">Grado da definire: lo propone chi lo sale.</p>' : ''}
          ${b.in_apertura ? '<p class="apertura">🚧 Progetto in via di apertura: prese, nome o grado possono ancora cambiare.</p>' : ''}
        </div>
        ${me.admin ? `<button type="button" class="btn-bench ${b.benchmark ? 'attivo' : ''}" data-azione="benchmark"
          aria-pressed="${b.benchmark}" title="${b.benchmark ? 'Togli dai benchmark' : 'Rendi benchmark'}">
          <span class="stella" aria-hidden="true">${b.benchmark ? '★' : '☆'}</span><span>Benchmark</span></button>` : ''}
      </div>
      <div class="azioni-blocco">
        <button type="button" class="btn ${b.progetto ? 'attivo' : ''}" data-azione="progetto" aria-pressed="${b.progetto}">
          ${b.progetto ? '★ Togli dagli obiettivi' : '☆ Aggiungi agli obiettivi'}</button>
        ${b.salitoDaMe
          ? `<button type="button" class="btn completato" data-azione="mie-salite" aria-label="Completato: vedi le salite">✓ Completato</button>
             <button type="button" class="btn primario intera" data-azione="rifatto">🔁 Rifatto</button>`
          : `<button type="button" class="btn primario" data-azione="salita">✓ Segna salita</button>
             ${training ? '<button type="button" class="btn intera" data-azione="provato">✗ Provato, non chiuso</button>' : ''}`}
      </div>
      ${b.in_apertura && modificabile ? `<div class="azioni-apertura">
        <a class="btn" href="#/modifica/${esc(b.id)}">Modifica</a>
        <button type="button" class="btn" data-azione="concludi">✓ Concludi il progetto</button>
      </div>` : ''}
      ${b.note ? `<p class="note-blocco">${esc(b.note)}</p>` : ''}
      <button type="button" class="riga-dettagli" data-azione="espandi" aria-expanded="${aperto}" aria-controls="dettagli-blocco">
        <span>${aperto ? 'Nascondi dettagli' : `Dettagli e salite (${b.nSalite})`}</span>${ICONE.su}
      </button>
      <div class="info-dettagli" id="dettagli-blocco" ${aperto ? '' : 'hidden'}>
        ${b.preseMancanti ? `<p class="avviso">${b.preseMancanti} ${b.preseMancanti === 1 ? 'presa' : 'prese'} di questo blocco non ${b.preseMancanti === 1 ? 'è' : 'sono'} più sulla mappa (la mappatura è cambiata).</p>` : ''}
        ${LEGENDA}
        <h3>Chi l'ha salito (${b.nSalite})</h3>
        ${htmlSalite(b, me, der.utenti)}
        ${b.provatiMiei.length ? `<h3>I tuoi tentativi <small class="testo-tenue">(li vedi solo tu)</small></h3>
          <ul class="elenco-salite">${b.provatiMiei.map((t) => `<li><div>
            <span class="voce-meta">${formattaData(t.data)}</span> <span class="badge provato">✗ ${esc(testoTentativi(t.tentativi).replace('al primo colpo', '1 tentativo'))}</span>
            ${t.nota ? `<p class="nota-salita">${esc(t.nota)}</p>` : ''}</div>
            <button type="button" class="btn-icona" data-azione="cancella-provato" data-id="${esc(t.id)}" aria-label="Cancella i tentativi del ${formattaData(t.data)}">${ICONE.x}</button></li>`).join('')}</ul>` : ''}
        ${modificabile ? `<div class="azioni-secondarie">
          <a class="btn" href="#/modifica/${esc(b.id)}">Modifica</a>
          <button type="button" class="btn pericolo" data-azione="elimina">Elimina</button>
        </div>` : ''}
        ${!modificabile && b.benchmark && b.tracciatore_id === me.id ? '<p class="testo-tenue">È un benchmark: ora solo l\'admin può modificarlo.</p>' : ''}
      </div>`;
  }

  async function segnaSalita(b) {
    const dlg = $('#dlg-salita');
    dlg.querySelector('[data-campo=blocco]').textContent = `${nomeBlocco(b)} · ${testoGrado(b)}`;
    dlg.querySelector('[data-campo=nota-benchmark]').hidden = !b.benchmark;
    // Dalla 1.5.0 del server si segna in quanti tentativi (1 = flash); prima solo la spunta Flash
    const conTentativi = versioneAlmeno(dati.getStato().versione, VERSIONE_TRAINING);
    const oggi = oggiISO();
    const { azione, valori } = await apriModulo(dlg, {
      // Il grado proposto parte da quello del blocco: chi è d'accordo non deve toccare niente
      valori: { data: oggi, flash: false, tentativi: '', grado_proposto: b.grado || '', nota: '' },
      prepara: (form) => {
        form.elements.data.max = oggi;
        form.querySelector('[data-campo=tentativi]').hidden = !conTentativi;
        form.querySelector('[data-campo=flash]').hidden = conTentativi;
      },
      valida: (v) => {
        const errori = [];
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.data)) errori.push('Inserisci la data.');
        else if (v.data > oggiISO()) errori.push('La data non può essere nel futuro.');
        if (conTentativi && !v.tentativi) errori.push('Scegli in quanti tentativi.');
        return errori;
      },
    });
    if (azione !== 'ok') return;
    const tentativi = conTentativi ? Number(valori.tentativi) : null;
    const flash = conTentativi ? tentativi === 1 : valori.flash === true;
    dati.esegui('logSend', {
      salita: {
        id: nuovoId('s'), blocco_id: b.id, data: valori.data, flash,
        grado_proposto: valori.grado_proposto, nota: valori.nota.trim(),
        ...(conTentativi ? { tipo: 'prima', tentativi } : {}),
      },
    });
    festeggia({ flash, benchmark: b.benchmark === true });
    const messaggio = b.benchmark
      ? (flash ? '★ Benchmark in flash ⚡' : '★ Benchmark salito 💪')
      : (flash ? 'Flash registrato ⚡' : `Salita registrata 💪${tentativi ? ` (${testoTentativi(tentativi)})` : ''}`);
    toast(messaggio, { tipo: 'ok' });
  }

  /** Provato e non chiuso: quanti tentativi oggi (privato, serve al livello). */
  async function segnaProvato(b) {
    const dlg = $('#dlg-provato');
    dlg.querySelector('[data-campo=blocco]').textContent = `${nomeBlocco(b)} · ${testoGrado(b)}`;
    const oggi = oggiISO();
    const { azione, valori } = await apriModulo(dlg, {
      valori: { data: oggi, tentativi: '', nota: '' },
      prepara: (form) => { form.elements.data.max = oggi; },
      valida: (v) => {
        const errori = [];
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.data)) errori.push('Inserisci la data.');
        else if (v.data > oggiISO()) errori.push('La data non può essere nel futuro.');
        if (!v.tentativi) errori.push('Scegli quanti tentativi.');
        return errori;
      },
    });
    if (azione !== 'ok') return;
    dati.esegui('logAttempt', { tentativo: { id: nuovoId('t'), blocco_id: b.id, data: valori.data, tentativi: Number(valori.tentativi), nota: valori.nota.trim() } });
    toast('Tentativi segnati: la prossima volta va meglio 💪', { durata: 2500 });
  }

  /** Blocco già salito e rifatto: data, tentativi (se il server li salva) e nota. */
  async function segnaRifatto(b) {
    const dlg = $('#dlg-rifatto');
    dlg.querySelector('[data-campo=blocco]').textContent = `${nomeBlocco(b)} · ${testoGrado(b)}`;
    const conTentativi = versioneAlmeno(dati.getStato().versione, VERSIONE_TENTATIVI);
    const oggi = oggiISO();
    const { azione, valori } = await apriModulo(dlg, {
      valori: { data: oggi, tentativi: '', nota: '' },
      prepara: (form) => {
        form.elements.data.max = oggi;
        form.querySelector('[data-campo=tentativi]').hidden = !conTentativi;
      },
      valida: (v) => {
        const errori = [];
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.data)) errori.push('Inserisci la data.');
        else if (v.data > oggiISO()) errori.push('La data non può essere nel futuro.');
        if (conTentativi && !v.tentativi) errori.push('Scegli in quanti tentativi.');
        return errori;
      },
    });
    if (azione !== 'ok') return;
    const tentativi = conTentativi ? Number(valori.tentativi) : null;
    dati.esegui('logSend', {
      salita: { id: nuovoId('s'), blocco_id: b.id, data: valori.data, flash: false, grado_proposto: '', nota: valori.nota.trim(), tentativi, tipo: 'ripetizione' },
    });
    toast(`🔁 Rifatto${tentativi ? ` ${testoTentativi(tentativi)}` : ''} 😺`, { tipo: 'ok' });
  }

  /**
   * Concludere un progetto = dargli nome e grado e toglierlo dai 🚧 Progetti, in un passo solo.
   * Il grado parte da quello del tracciatore o, se manca, da quello proposto da chi l'ha salito.
   */
  async function concludi(b) {
    // Prese non più mappate: il server rifiuterebbe il blocco, vanno sistemate nell'editor
    if (b.preseMancanti) {
      toast('Alcune prese non sono più sulla mappa: sistemale, poi togli la spunta «progetto».', { durata: 5000 });
      location.hash = `#/modifica/${b.id}`;
      return;
    }
    const dlg = $('#dlg-concludi');
    const proposto = b.gradoProposto;
    const nota = dlg.querySelector('[data-campo=proposto]');
    nota.hidden = !proposto || !!b.grado;
    nota.textContent = proposto ? `Grado proposto da chi l'ha salito: ${proposto.grado} (${proposto.n} ${proposto.n === 1 ? 'voto' : 'voti'}).` : '';
    const { azione, valori } = await apriModulo(dlg, {
      valori: { nome: b.nome || '', grado: b.grado || (proposto && proposto.grado) || '' },
      valida: (v) => [
        ...(v.nome.trim() ? [] : ['Scrivi il nome.']),
        ...(v.grado ? [] : ['Scegli il grado.']),
      ],
    });
    if (azione !== 'ok') return;
    dati.esegui('updateBlock', {
      blocco: { id: b.id, nome: valori.nome.trim(), grado: valori.grado, note: b.note || '', prese: b.prese, in_apertura: false },
    });
    toast('Progetto concluso: ora è tra i blocchi.', { tipo: 'ok' });
  }

  info.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-azione]');
    if (!el) return;
    const b = dati.getDerivato().perId.get(id);
    if (!b) return;
    switch (el.dataset.azione) {
      case 'espandi': {
        const aperto = info.classList.toggle('aperto');
        render();
        if (!aperto) info.scrollTop = 0;
        info.querySelector('.riga-dettagli').focus();
        break;
      }
      case 'mie-salite': {
        // Già salito: si aprono i dettagli con le salite (da lì la propria si può cancellare)
        info.classList.add('aperto');
        render();
        const lista = info.querySelector('.elenco-salite');
        if (lista) lista.scrollIntoView({ block: 'nearest' });
        break;
      }
      case 'progetto':
        dati.esegui('toggleProject', { blocco_id: b.id, attivo: !b.progetto });
        toast(b.progetto ? 'Tolto dai tuoi obiettivi' : 'Aggiunto ai tuoi obiettivi', { durata: 2000 });
        break;
      case 'concludi':
        concludi(b);
        break;
      case 'salita':
        segnaSalita(b);
        break;
      case 'rifatto':
        segnaRifatto(b);
        break;
      case 'provato':
        segnaProvato(b);
        break;
      case 'cancella-provato':
        if (await conferma({ titolo: 'Cancellare questi tentativi?', ok: 'Cancella', pericolo: true })) {
          dati.esegui('deleteAttempt', { id: el.dataset.id });
        }
        break;
      case 'benchmark':
        dati.esegui('setBenchmark', { id: b.id, benchmark: !b.benchmark });
        toast(b.benchmark ? 'Non è più un benchmark' : '★ Ora è un benchmark', { durata: 2500 });
        break;
      case 'elimina':
        if (await conferma({
          titolo: `Eliminare «${b.nome}»?`,
          testo: b.nSalite ? `Il blocco ha ${b.nSalite} ${b.nSalite === 1 ? 'salita registrata' : 'salite registrate'}: spariranno dagli storici.` : 'Il blocco sparirà dalla lista.',
          ok: 'Elimina',
          pericolo: true,
        })) {
          dati.esegui('deleteBlock', { id: b.id });
          location.replace('#/blocchi');
          toast('Blocco eliminato');
        }
        break;
      case 'cancella-salita':
        if (await conferma({ titolo: 'Cancellare questa salita?', ok: 'Cancella', pericolo: true })) {
          dati.esegui('deleteSend', { id: el.dataset.id });
        }
        break;
      default:
    }
  });

  render();
  return {
    aggiorna: render,
    smonta() {
      pannello.distruggi();
      document.removeEventListener('keydown', tasti);
      azioniHeader.onclick = null;
    },
  };
}
