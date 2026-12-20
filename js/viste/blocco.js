import * as dati from '../dati.js';
import { Pannello } from '../pannello.js';
import { nuovoId, oggiISO, puoModificare } from '../logica.js';
import {
  $, esc, formattaData, classeGrado, impostaHeader, apriModulo, conferma, toast, ICONE,
} from '../ui.js';

const CONFIG = self.CATBOARD_CONFIG;

const LEGENDA = `<p class="legenda">
  <span style="--c: var(--c-partenza)">Partenza</span><span style="--c: var(--c-mano)">Mano</span>
  <span style="--c: var(--c-top)">Top</span><em>piedi: prese segnate + piedini della base</em></p>`;

export function monta(main, [id]) {
  main.classList.add('piena');
  main.innerHTML = `
    <div class="pannello-wrap"><div id="pannello"></div></div>
    <section class="pannello-info" id="info"></section>`;
  const pannello = new Pannello($('#pannello', main), {
    src: CONFIG.FOTO_PANNELLO, raggio: CONFIG.RAGGIO_PRESA, modalita: 'vista',
  });
  const info = $('#info', main);
  let firmaPrese = '';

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
    impostaHeader({ titolo: b ? b.nome : 'Blocco', indietro: '#/blocchi' });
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
    info.innerHTML = `
      <div class="info-testa">
        <span class="grado grande ${classeGrado(b.grado)}">${esc(b.grado)}</span>
        <div>
          <h2>${b.benchmark ? '<span class="badge bench">★ Benchmark</span>' : ''}${esc(b.nome)}</h2>
          <p class="voce-meta">di ${esc(b.nomeTracciatore)} · ${formattaData(b.creato_il)} · ${b.nSalite} ${b.nSalite === 1 ? 'salita' : 'salite'}${b.salitoDaMe ? ' · <b>✓ salito da te</b>' : ''}</p>
          ${b.gradoProposto ? `<p class="proposto">Grado proposto: ≈ ${esc(b.gradoProposto.grado)} (${b.gradoProposto.n} voti)</p>` : ''}
        </div>
      </div>
      <div class="azioni-blocco">
        <button type="button" class="btn ${b.progetto ? 'attivo' : ''}" data-azione="progetto" aria-pressed="${b.progetto}">
          ${b.progetto ? '★ Rimuovi dai progetti' : '☆ Aggiungi ai progetti'}</button>
        <button type="button" class="btn primario" data-azione="salita">✓ Segna salita</button>
      </div>
      ${b.note ? `<p class="note-blocco">${esc(b.note)}</p>` : ''}
      <button type="button" class="riga-dettagli" data-azione="espandi" aria-expanded="${aperto}" aria-controls="dettagli-blocco">
        <span>${aperto ? 'Nascondi dettagli' : `Dettagli e salite (${b.nSalite})`}</span>${ICONE.su}
      </button>
      <div class="info-dettagli" id="dettagli-blocco" ${aperto ? '' : 'hidden'}>
        ${b.preseMancanti ? `<p class="avviso">${b.preseMancanti} ${b.preseMancanti === 1 ? 'presa' : 'prese'} di questo blocco non ${b.preseMancanti === 1 ? 'è' : 'sono'} più sulla mappa (la mappatura è cambiata).</p>` : ''}
        ${LEGENDA}
        <h3>Chi l'ha salito (${b.nSalite})</h3>
        ${htmlSalite(b, me, der.utenti)}
        ${modificabile || me.admin ? `<div class="azioni-secondarie">
          ${modificabile ? `<a class="btn" href="#/modifica/${esc(b.id)}">Modifica</a>
            <button type="button" class="btn pericolo" data-azione="elimina">Elimina</button>` : ''}
          ${me.admin ? `<button type="button" class="btn" data-azione="benchmark">${b.benchmark ? 'Togli benchmark' : '★ Rendi benchmark'}</button>` : ''}
        </div>` : ''}
        ${!modificabile && b.benchmark && b.tracciatore_id === me.id ? '<p class="testo-tenue">È un benchmark: ora solo l\'admin può modificarlo.</p>' : ''}
      </div>`;
  }

  async function segnaSalita(b) {
    const dlg = $('#dlg-salita');
    dlg.querySelector('[data-campo=blocco]').textContent = `${b.nome} · ${b.grado}`;
    dlg.querySelector('[data-campo=nota-benchmark]').hidden = !b.benchmark;
    const oggi = oggiISO();
    const { azione, valori } = await apriModulo(dlg, {
      valori: { data: oggi, flash: false, grado_proposto: '', nota: '' },
      prepara: (form) => { form.elements.data.max = oggi; },
      valida: (v) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.data)) return ['Inserisci la data.'];
        if (v.data > oggiISO()) return ['La data non può essere nel futuro.'];
        return [];
      },
    });
    if (azione !== 'ok') return;
    dati.esegui('logSend', {
      salita: {
        id: nuovoId('s'), blocco_id: b.id, data: valori.data, flash: valori.flash === true,
        grado_proposto: valori.grado_proposto, nota: valori.nota.trim(),
      },
    });
    toast(valori.flash ? 'Flash registrato ⚡' : 'Salita registrata 💪', { tipo: 'ok' });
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
      case 'progetto':
        dati.esegui('toggleProject', { blocco_id: b.id, attivo: !b.progetto });
        toast(b.progetto ? 'Tolto dai tuoi progetti' : 'Aggiunto ai tuoi progetti', { durata: 2000 });
        break;
      case 'salita':
        segnaSalita(b);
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
  return { aggiorna: render, smonta: () => pannello.distruggi() };
}
