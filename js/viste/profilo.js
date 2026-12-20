import * as dati from '../dati.js';
import { MOCK, strumentiMock } from '../api.js';
import { statisticheUtente, progressoPerGrado } from '../logica.js';
import {
  esc, formattaData, formattaOra, impostaHeader, conferma, toast, testoGrado, nomeBlocco,
} from '../ui.js';
import { voceBlocco } from './lista.js';

/**
 * Colonne verticali, una per grado, sulla stessa scala: la traccia chiara è alta quanto i blocchi
 * disponibili di quel grado, la parte piena quanti ne hai fatti. Sopra "fatti/disponibili".
 */
function colonne(righe, descrizione) {
  const max = Math.max(1, ...righe.map((r) => r.disponibili));
  return `<ol class="colonne" aria-label="${esc(descrizione)}">${righe.map((r) => {
    const tutti = r.fatti === r.disponibili;
    const testo = `${r.grado}: ${r.fatti} su ${r.disponibili}${tutti ? ', tutti fatti' : ''}`;
    return `<li class="${tutti ? 'completo' : ''}" aria-label="${esc(testo)}" title="${esc(testo)}">
      <span class="col-area" aria-hidden="true">
        <span class="col-traccia" style="height:${(r.disponibili / max) * 100}%">
          <span class="col-num">${r.fatti}/${r.disponibili}${tutti ? ' ✓' : ''}</span>
          <span class="col-riempi" style="height:${(r.fatti / r.disponibili) * 100}%"></span>
        </span>
      </span>
      <span class="col-grado" aria-hidden="true">${esc(r.grado)}</span>
    </li>`;
  }).join('')}</ol>`;
}

export function monta(main) {
  impostaHeader({ titolo: 'Il mio profilo' });
  let offlineDemo = false;

  async function render() {
    const me = dati.getMe();
    if (!me) return;
    const der = dati.getDerivato();
    const st = statisticheUtente(der, me.id);
    const perGrado = progressoPerGrado(der, me.id);
    const benchPerGrado = progressoPerGrado(der, me.id, { soloBenchmark: true });
    const obiettivi = der.blocchi.filter((b) => b.progetto);
    const mieiInApertura = der.blocchi.filter((b) => b.in_apertura && b.tracciatore_id === me.id);
    const sync = dati.getSync();
    main.innerHTML = `
      <div class="profilo">
        <div class="profilo-testa">
          <span class="avatar" aria-hidden="true">${esc(me.nome.slice(0, 1).toUpperCase())}</span>
          <div><h2>${esc(me.nome)}</h2>${me.admin ? '<span class="badge admin">Admin</span>' : ''}</div>
        </div>

        <div class="tessere">
          <div class="tessera"><b>${st.nBlocchi}</b><span>blocchi saliti</span></div>
          <div class="tessera"><b>${st.nFlash}</b><span>flash ⚡</span></div>
          <div class="tessera"><b>${st.gradoMax || '–'}</b><span>grado massimo</span></div>
          <div class="tessera"><b>${st.nBenchmark}</b><span>benchmark saliti</span></div>
        </div>

        <section class="sezione" aria-labelledby="t-grado">
          <h2 id="t-grado">Blocchi fatti per grado</h2>
          ${perGrado.length
            ? `<p class="testo-tenue sottotitolo">fatti / disponibili · la parte piena è quanti ne hai fatti</p>
               ${colonne(perGrado, 'Blocchi fatti per grado, sui disponibili')}`
            : '<p class="testo-tenue">Ancora nessun blocco.</p>'}
        </section>

        ${benchPerGrado.length ? `<section class="sezione" aria-labelledby="t-bench">
          <h2 id="t-bench">★ Benchmark fatti per grado</h2>
          ${colonne(benchPerGrado, 'Benchmark fatti per grado, sui disponibili')}
        </section>` : ''}

        <section class="sezione" aria-labelledby="t-obiettivi">
          <h2 id="t-obiettivi">Obiettivi (${obiettivi.length})</h2>
          ${obiettivi.length
            ? `<ul class="lista-blocchi" style="padding:0">${obiettivi.map(voceBlocco).join('')}</ul>`
            : '<p class="testo-tenue">Nessun obiettivo. Aggiungi i blocchi che vuoi chiudere dalla loro pagina.</p>'}
        </section>

        ${mieiInApertura.length ? `<section class="sezione" aria-labelledby="t-apertura">
          <h2 id="t-apertura">🚧 I tuoi progetti in apertura (${mieiInApertura.length})</h2>
          <ul class="lista-blocchi" style="padding:0">${mieiInApertura.map(voceBlocco).join('')}</ul>
        </section>` : ''}

        <section class="sezione" aria-labelledby="t-storico">
          <h2 id="t-storico">Storico salite (${st.salite.length})</h2>
          ${st.salite.length ? `<ul class="storico">${st.salite.map((s) => `
            <li><a href="#/blocco/${esc(s.blocco_id)}">
              <span class="g">${esc(testoGrado(s.blocco))}</span>
              <span><b>${esc(nomeBlocco(s.blocco))}</b>${s.flash ? ' ⚡' : ''}<br>
                <span class="quando">${formattaData(s.data)}${s.grado_proposto ? ` · proposto ${esc(s.grado_proposto)}` : ''}</span></span>
              ${s.blocco.benchmark ? '<span class="badge bench" title="Benchmark">★ B</span>' : '<span></span>'}
            </a></li>`).join('')}</ul>` : '<p class="testo-tenue">Le tue salite compariranno qui.</p>'}
        </section>

        <section class="sezione" aria-labelledby="t-tracciati">
          <h2 id="t-tracciati">Blocchi tracciati da te: ${st.tracciati}</h2>
        </section>

        ${me.admin ? `
        <section class="sezione" aria-labelledby="t-admin">
          <h2 id="t-admin">Admin</h2>
          <p class="testo-tenue">Prese mappate: ${dati.getStato().prese.length}. Per promuovere un blocco a benchmark apri la sua pagina.</p>
          <div class="riga-azioni"><a class="btn" href="#/mappa">Mappa prese</a></div>
        </section>` : ''}

        <section class="sezione" aria-labelledby="t-dati">
          <h2 id="t-dati">Dati</h2>
          <p class="testo-tenue">Ultimo aggiornamento: ${formattaOra(sync.ultima)}${sync.inAttesa ? ` · ${sync.inAttesa} modifiche in attesa di invio` : ''}</p>
          <div class="riga-azioni">
            <button type="button" class="btn" data-azione="aggiorna">Aggiorna ora</button>
            <button type="button" class="btn pericolo" data-azione="esci">Esci</button>
          </div>
          <p class="testo-tenue">L'app si comporta in modo strano o non si aggiorna?
            <button type="button" class="link-testo" data-azione="ricarica-app">Ricaricala da zero</button>
            (resti collegato e non perdi nulla).</p>
        </section>

        ${MOCK ? `
        <section class="sezione" aria-labelledby="t-demo">
          <h2 id="t-demo">Strumenti demo</h2>
          <p class="testo-tenue">Il backend è simulato nel browser (vero Code.gs su un finto Sheet).</p>
          <div class="riga-azioni">
            <button type="button" class="btn" data-azione="offline" aria-pressed="${offlineDemo}">${offlineDemo ? 'Torna online' : 'Simula offline'}</button>
            <button type="button" class="btn pericolo" data-azione="reset-demo">Reimposta dati demo</button>
          </div>
        </section>` : ''}
      </div>`;
  }

  main.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-azione]');
    if (!el) return;
    switch (el.dataset.azione) {
      case 'aggiorna':
        await dati.sincronizza();
        render();
        break;
      case 'ricarica-app': {
        // Toglie i file dell'app salvati sul telefono e li riscarica; login e dati restano (localStorage)
        try {
          if (window.caches) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
          const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
          if (reg) await reg.unregister();
        } catch (err) { /* si ricarica comunque */ }
        location.reload();
        break;
      }
      case 'esci': {
        const n = dati.getSync().inAttesa;
        if (n && !(await conferma({
          titolo: 'Uscire comunque?',
          testo: `${n} ${n === 1 ? 'modifica non è ancora stata salvata' : 'modifiche non sono ancora state salvate'} sul server: uscendo andranno perse.`,
          ok: 'Esci',
          pericolo: true,
        }))) return;
        dati.logout();
        location.hash = '#/login';
        break;
      }
      case 'offline': {
        const mock = await strumentiMock();
        offlineDemo = !mock.isOffline();
        mock.impostaOffline(offlineDemo);
        toast(offlineDemo ? 'Offline simulato: le modifiche restano in coda.' : 'Di nuovo online.');
        if (!offlineDemo) dati.sincronizza();
        render();
        break;
      }
      case 'reset-demo': {
        if (!(await conferma({ titolo: 'Reimpostare la demo?', testo: 'Tutti i dati demo tornano a quelli iniziali.', ok: 'Reimposta', pericolo: true }))) return;
        const mock = await strumentiMock();
        mock.reimposta();
        dati.logout();
        location.hash = '#/login';
        break;
      }
      default:
    }
  });

  if (MOCK) strumentiMock().then((m) => { offlineDemo = m.isOffline(); render(); });
  render();
  return { aggiorna: render };
}
