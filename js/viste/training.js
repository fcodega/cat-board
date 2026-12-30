/**
 * Training: livello, seduta del giorno (riscaldamento, forma, parte principale con i progetti 🚧, dita),
 * settimana, profilo atleta e test di forza. Tutto personale: il server manda a ognuno solo i suoi dati.
 * La seduta in corso resta salvata sul telefono, così si può aprire il Timer o un blocco e tornare.
 */
import * as dati from '../dati.js';
import {
  GRADI, nuovoId, oggiISO, versioneAlmeno, VERSIONE_TRAINING, testoLivello, gradiDellaFascia, NOMI_FASCE,
  pianoOggi, componiSeduta, versioneConsigliata, protocolliDita, PROTOCOLLI, SEDUTE_INFO,
  NOMI_SEDUTA, VERSIONI, percentualeTest, testoTentativi, lunediDi, formattaGiorno, ditaPerSeduta, NOMI_FASE, sedutaDaSalvare,
  PRE_RISCALDAMENTO, RECUPERO_FINE_RISCALDAMENTO, recuperoRiscaldamento, prossimoRiscaldamento,
} from '../logica.js';
import {
  $, esc, impostaHeader, apriModulo, conferma, toast, classeGrado, testoGrado, nomeBlocco, festeggia, opzioniGradi,
} from '../ui.js';
import { htmlScheda } from './schede.js';
import { BIP, preparaAudio, riprendiAudio, chiudiAudio, bip } from '../suoni.js';

const K_SEDUTA = 'cb.seduta';
const K_TIMER = 'cb.training'; // impostazioni del Timer (vedi timer.js)
const K_TIMER_BLOCCHI = 'cb.training.blocchi';

function leggiSeduta(utenteId) {
  try {
    const s = JSON.parse(localStorage.getItem(K_SEDUTA) || 'null');
    return s && s.utente_id === utenteId ? s : null;
  } catch (e) { return null; }
}
function scriviSeduta(s) {
  try {
    if (s) localStorage.setItem(K_SEDUTA, JSON.stringify(s));
    else localStorage.removeItem(K_SEDUTA);
  } catch (e) { /* niente */ }
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const opzioniTentativi = (scelto = '', vuota = 'Tentativi…') => `<option value="">${vuota}</option>${[1, 2, 3, 4, 5]
  .map((n) => `<option value="${n}" ${String(scelto) === String(n) ? 'selected' : ''}>${n === 1 ? '1 · al primo colpo' : n === 5 ? '5 o più' : n}</option>`).join('')}`;

export function monta(main) {
  impostaHeader({ titolo: 'Training' });
  let seduta = null;
  let timerRecupero = 0; // il conto del recupero (seduta.recupero = { fine, dopo }) gira finché la vista è aperta
  let sveglia = null; // schermo acceso mentre conta
  let bipFinoA = 0; // fino a quando suona il "Via!": l'audio si libera dopo

  function vecchio() {
    return !versioneAlmeno(dati.getStato().versione, VERSIONE_TRAINING);
  }

  function rigaBlocco(b, extra = '') {
    return `<a class="riga-blocco" href="#/blocco/${esc(b.id)}">
      <span class="grado mini ${classeGrado(b.grado)}">${esc(testoGrado(b))}</span>
      <span class="${b.nome ? '' : 'senza-nome'}">${esc(nomeBlocco(b))}${b.benchmark ? ' <span class="badge bench">★ B</span>' : ''}</span>
      ${extra}
    </a>`;
  }

  /* ---------- Sezioni ---------- */

  function htmlLivello(stato) {
    const t = testoLivello(stato.livello);
    if (!t) {
      return `<section class="sezione" aria-labelledby="t-livello"><h2 id="t-livello">Il tuo livello</h2>
        <p class="testo-tenue">Compare quando hai segnato qualche salita (meglio coi tentativi) o il grado massimo nel profilo atleta.</p></section>`;
    }
    const fascia = (id) => {
      const g = gradiDellaFascia(stato.livello, id).filter((x) => GRADI.indexOf(x) >= GRADI.indexOf('5'));
      return g.length ? `${g[0]}${g.length > 1 ? `–${g[g.length - 1]}` : ''}` : '—';
    };
    return `<section class="sezione livello-card" aria-labelledby="t-livello">
      <h2 id="t-livello">Il tuo livello</h2>
      <div class="livello-cifre">
        <div><b class="livello-grado"><span class="grado ${classeGrado(t.gradoTondo)}">${esc(t.grado)}</span></b><span>grado limite, ${esc(t.margine)}</span></div>
        <div><b>${t.punteggio}</b><span>punteggio (8A = 1000)</span></div>
      </div>
      ${t.provvisorio ? '<p class="avviso">Provvisorio: servono più salite recenti, meglio coi tentativi.</p>' : ''}
      <dl class="fasce-mie">
        <div><dt>Volume</dt><dd>${esc(fascia('volume'))}</dd></div>
        <div><dt>Duro</dt><dd>${esc(fascia('duro'))}</dd></div>
        <div><dt>Limite</dt><dd>${esc(fascia('limite'))}</dd></div>
      </dl>
      <p class="testo-tenue piccolo">Limite: il grado che chiudi una volta su due in 5 buoni tentativi. Si aggiorna a ogni salita, coi tentativi${stato.profilo && stato.profilo.grado_flash ? ` e con quello che dici nel profilo (flash fino al ${esc(stato.profilo.grado_flash)})` : ''}. ${stato.profilo && stato.profilo.grado_flash ? '' : 'Nel profilo atleta dimmi cosa fai al primo colpo quasi sempre: è il dato che lo rende preciso.'}</p>
    </section>`;
  }

  function htmlPiano(stato, piano) {
    const info = SEDUTE_INFO[piano.tipo];
    const altri = ['A', 'B', 'C'].filter((t) => t !== piano.tipo);
    const fatte = piano.sequenza.map((t) => `<span class="chip-seduta ${piano.fatte.includes(t) ? 'fatta' : ''}">${t} · ${NOMI_SEDUTA[t]}${piano.fatte.includes(t) ? ' ✓' : ''}</span>`).join('');
    return `<section class="sezione oggi" aria-labelledby="t-oggi">
      <h2 id="t-oggi">Oggi</h2>
      <div class="oggi-card">
        <p class="oggi-tipo"><span class="sigla-seduta">${piano.tipo}</span> ${esc(info.titolo)} <small>${esc(info.sotto)}</small></p>
        ${piano.motivo ? `<p class="testo-tenue">${esc(piano.motivo)}</p>` : ''}
        ${piano.oggiFatta ? '<p class="avviso">Hai già fatto una seduta oggi: il riposo fa parte dell\'allenamento.</p>' : ''}
        <p class="testo-tenue piccolo">Settimana ${piano.settimanaCiclo} di 4${piano.scarico ? ' (scarico)' : ''} · ${fatte}</p>
        ${NOMI_FASE[piano.fase] ? `<p class="testo-tenue piccolo">Dita: fase di ${esc(NOMI_FASE[piano.fase].nome.toLowerCase())}, ${esc(NOMI_FASE[piano.fase].testo)}.</p>` : ''}
        <div class="riga-azioni">
          <button type="button" class="btn primario" data-azione="inizia" data-tipo="${piano.tipo}">Inizia la seduta</button>
        </div>
        <p class="testo-tenue piccolo">Oppure: ${altri.map((t) => `<button type="button" class="link-testo" data-azione="inizia" data-tipo="${t}">${NOMI_SEDUTA[t]}</button>`).join(' · ')}</p>
      </div>
    </section>`;
  }

  function htmlSeduta(stato, der) {
    const s = seduta;
    const info = SEDUTE_INFO[s.tipo];
    const per = (id) => der.perId.get(id);
    const testa = `<div class="seduta-testa">
      <p class="oggi-tipo"><span class="sigla-seduta">${s.tipo}</span> ${esc(info.titolo)}${s.versione ? ` <small>${esc(VERSIONI[s.versione].nome)}</small>` : ''}</p>
      <button type="button" class="btn primario" data-azione="fine-seduta" aria-label="Salva la seduta">💾 Salva</button>
      ${htmlConto(s, per)}
    </div>`;
    const piede = '<p class="piede-seduta"><button type="button" class="link-testo" data-azione="annulla-seduta">Annulla la seduta</button></p>';
    let corpo = '';
    if (s.fase === 'riscaldamento') {
      const righe = s.composizione.riscaldamento.map((id) => per(id)).filter(Boolean);
      const pre = s.pre || [];
      const aperta = s.preAperta ?? pre.length < PRE_RISCALDAMENTO.length; // finita si chiude, se non l'hai aperta tu
      corpo = `<details class="pre-riscaldamento" ${aperta ? 'open' : ''}>
          <summary data-azione="pre-apri"><h3>Prima, a terra <small>8–10 minuti${pre.length ? ` · ${pre.length}/${PRE_RISCALDAMENTO.length} ✓` : ''}</small></h3></summary>
          <ul class="lista-seduta lista-pre">${PRE_RISCALDAMENTO.map((x) => `<li class="${pre.includes(x.id) ? 'fatto' : ''}">
            <span class="voce-pre">${esc(x.testo)} <b>${esc(x.dose)}</b></span>
            <button type="button" class="btn-spunta" data-azione="pre" data-id="${x.id}" aria-pressed="${pre.includes(x.id)}" aria-label="Fatto: ${esc(x.testo)}">✓</button></li>`).join('')}</ul>
        </details>
        <h3>Sul pannello</h3>
        <p class="testo-tenue">Dal più facile, con calma i primi, poi qualcuno più esplosivo. Tocca ✓ quando l'hai fatto: parte da solo il recupero.</p>
        <ul class="lista-seduta">${righe.map((b) => `<li class="${s.riscaldati.includes(b.id) ? 'fatto' : ''}">${rigaBlocco(b)}
          <button type="button" class="btn-spunta" data-azione="riscaldato" data-id="${esc(b.id)}" aria-pressed="${s.riscaldati.includes(b.id)}" aria-label="Fatto ${esc(nomeBlocco(b))}">✓</button></li>`).join('')
          || '<li class="testo-tenue">Nessun blocco facile mappato: scaldati come preferisci, 15–20 minuti.</li>'}</ul>
        <div class="riga-azioni"><button type="button" class="btn primario" data-azione="vai-termometro">Avanti</button></div>`;
    } else if (s.fase === 'termometro') { // (il nome è rimasto: ora si chiede solo come stai)
      corpo = `<h3>Come stai oggi?</h3>
        <fieldset class="forma"><legend>Come ti senti, da 1 a 5</legend>
          ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="btn ${Number(s.forma) === n ? 'attivo' : ''}" data-azione="forma" data-valore="${n}" aria-pressed="${Number(s.forma) === n}">${n}</button>`).join('')}
        </fieldset>
        ${s.forma ? `<fieldset class="versioni"><legend>La seduta di oggi</legend>
          ${Object.entries(VERSIONI).map(([id, v]) => `<label class="spunta"><input type="radio" name="versione" value="${id}" ${s.versioneScelta === id ? 'checked' : ''}>
            <span>${esc(v.nome)}${id === s.versioneConsigliata ? ' <small>(consigliata)</small>' : ''} <small>${esc(v.testo)}</small></span></label>`).join('')}
        </fieldset>` : ''}
        <div class="riga-azioni"><button type="button" class="btn primario" data-azione="vai-principale" ${s.forma ? '' : 'disabled'}>Inizia la parte principale</button></div>`;
    } else {
      const righe = s.composizione.principale.map((id) => per(id)).filter(Boolean);
      // Le sedute Progetti iniziate prima che ci fossero i 🚧 li calcolano adesso
      const idsProgetti = s.composizione.progetti || (s.tipo === 'B' ? componiSeduta({ tipo: 'B', der, livello: stato.livello }).progetti : []);
      const progetti = idsProgetti.map((id) => per(id)).filter(Boolean);
      const conRecupero = s.tipo === 'B' || s.tipo === 'C';
      // Forza e potenza vanno subito dopo il riscaldamento, prima del pannello: mai con le dita stanche. Le
      // ripetute che pompano (fase di resistenza) invece vanno in fondo, dopo i blocchi.
      const p = s.conDita ? protocolliDita({ profilo: stato.profilo, livello: stato.livello, test: stato.test || [], sedute: stato.sedute || [], oggi: oggiISO(), tipo: s.tipo }) : null;
      const dita = p && p.momento === 'prima' ? htmlDita(stato, p) : '';
      const ditaDopo = p && p.momento === 'dopo' ? htmlDita(stato, p) : '';
      corpo = `${dita}
        <h3>${dita ? '2 · ' : ''}${esc(info.titolo)}</h3>
        <p class="testo-tenue">${esc(info.regola)}</p>
        ${conRecupero ? `<div class="recupero"><button type="button" class="btn" data-azione="recupero" data-secondi="${s.tipo === 'B' ? 240 : 180}">⏱ Recupero ${s.tipo === 'B' ? '4' : '3'} min</button></div>` : ''}
        <ul class="lista-seduta principale">${righe.map((b) => rigaEsito(s, b)).join('')
          || '<li class="testo-tenue">Nessun blocco adatto oggi: servono più blocchi graduati in questa fascia.</li>'}</ul>
        ${progetti.length ? `<h3>🚧 Progetti in apertura</h3>
          <p class="testo-tenue">Tutti quelli aperti, anche senza grado: provali e segna com'è andata.</p>
          <ul class="lista-seduta progetti">${progetti.map((b) => rigaEsito(s, b)).join('')}</ul>` : ''}
        ${ditaDopo}
        <div class="riga-azioni"><button type="button" class="btn primario" data-azione="fine-seduta">💾 Salva e chiudi la seduta</button></div>
        <p class="testo-tenue piccolo">Finché non la salvi la seduta non conta nel piano della settimana. Se resta aperta, il giorno dopo si salva da sola.</p>`;
    }
    return `<section class="sezione seduta" aria-label="Seduta in corso">${testa}${corpo}${piede}</section>`;
  }

  /** Il conto del recupero, nell'intestazione fissa della seduta: tempo, cosa viene dopo, +30 s, Salta. */
  function htmlConto(s, per) {
    const r = s.recupero;
    if (!r || r.fine <= Date.now()) return '';
    let dopo = 'il prossimo blocco';
    const b = r.dopo && r.dopo !== 'principale' && r.dopo !== 'blocco' ? per(r.dopo) : null;
    if (r.dopo === 'principale') dopo = 'la parte principale';
    else if (b) dopo = `<span class="grado mini ${classeGrado(b.grado)}">${esc(testoGrado(b))}</span> <span class="conto-nome">${esc(nomeBlocco(b))}</span>`;
    return `<div class="conto-recupero" role="timer">
      <span class="conto-tempo" data-campo="tempo">${mmss(Math.ceil((r.fine - Date.now()) / 1000))}</span>
      <span class="conto-dopo"><small>poi:</small> ${dopo}</span>
      <button type="button" class="btn" data-azione="recupero-piu">+30 s</button>
      <button type="button" class="btn" data-azione="recupero-salta">Salta</button>
    </div>`;
  }

  /** Un blocco della parte principale: tentativi e ✓ / ✗, oppure com'è andata. */
  function rigaEsito(s, b) {
    const esito = s.esiti[b.id];
    const fascia = b.fascia ? `<span class="fascia ${b.fascia}">${esc(NOMI_FASCE[b.fascia])}</span>` : '';
    return `<li class="${esito ? 'fatto' : ''}">${rigaBlocco(b, fascia)}
      ${esito
        ? `<span class="esito ${esito.ok ? 'ok' : 'ko'}">${esito.ok ? '✓ chiuso' : '✗ non chiuso'}, ${esc(testoTentativi(esito.tentativi) || '')}</span>`
        : `<div class="esito-azioni"><select data-tentativi="${esc(b.id)}" aria-label="Tentativi su ${esc(nomeBlocco(b))}">${opzioniTentativi(s.tipo === 'A' || s.tipo === 'S' ? 1 : '')}</select>
          <button type="button" class="btn" data-azione="esito" data-ok="1" data-id="${esc(b.id)}">✓ Chiuso</button>
          <button type="button" class="btn" data-azione="esito" data-ok="0" data-id="${esc(b.id)}">✗ No</button></div>`}
    </li>`;
  }

  function htmlDita(stato, p) {
    const dopo = p.momento === 'dopo';
    const facoltative = !!seduta.ditaFacoltative;
    if (p.motivo) return facoltative ? '' : `<div class="dita-card"><h3>Dita</h3><p class="testo-tenue">${esc(p.motivo)}</p></div>`;
    if (!p.proposti.length) {
      return facoltative || dopo ? '' : '<div class="dita-card"><h3>Dita</h3><p class="testo-tenue">Trave e pan Güllich dal 6B in su: per ora meglio arrampicare.</p></div>';
    }
    const scelto = p.proposti.includes(seduta.dita) ? seduta.dita : p.proposti[0];
    const pr = PROTOCOLLI[scelto];
    const limite = stato.livello ? Math.round(stato.livello.limite) : null;
    let titolo = '1 · Prima le dita <small>10–15 minuti, adesso che sei caldo e fresco</small>';
    if (dopo) titolo = 'Per finire: resistenza delle dita <small>dopo i blocchi, 15–20 minuti</small>';
    else if (facoltative) titolo = '1 · Dita, se ti va <small>poche serie corte, poi i Progetti. Se oggi non ti va, salta</small>';
    // Sospensioni massime: serie e carico di oggi, dal ciclo e dal test
    const d = scelto === 'bm1000-max' ? p.dose : null;
    const carico = d && d.zavorra !== null ? `${d.zavorra >= 0 ? '+' : ''}${d.zavorra.toLocaleString('it-IT')} kg` : '';
    const dose = d ? `<p class="dose-oggi"><b>Oggi: ${d.serie} serie da 10 s${carico ? `, carico ${carico}` : ''}</b>
        <small>${carico ? `${d.percentuale}% del tuo ultimo test` : 'carico dal tuo test'}${d.mantenimento ? ', per mantenere' : ''}.</small></p>` : '';
    const scelta = p.proposti.length > 1
      ? `<label>Oggi <select id="sel-dita">${p.proposti.map((id) => `<option value="${id}" ${id === scelto ? 'selected' : ''}>${esc(PROTOCOLLI[id].attrezzo)} · ${esc(PROTOCOLLI[id].nome)}</option>`).join('')}</select></label>`
      : `<p class="testo-tenue">${esc(pr.attrezzo)} · <b>${esc(pr.nome)}</b></p>`;
    return `<div class="dita-card">
      <h3>${titolo}</h3>
      ${scelta}
      ${dose}
      ${htmlScheda(scelto, { limite, seduta: true, indice: p.campusFatte, sedute2: p.sedute2 })}
      <div class="riga-azioni">
        <button type="button" class="btn" data-azione="apri-timer" data-id="${scelto}"${d ? ` data-round="${d.serie}"` : ''}>Apri nel Timer</button>
        ${pr.tipoTest ? `<button type="button" class="btn" data-azione="nuovo-test" data-tipo="${pr.tipoTest}">Segna il test</button>` : ''}
        <button type="button" class="btn ${seduta.ditaFatta ? 'attivo' : ''}" data-azione="dita-fatta" data-id="${scelto}" aria-pressed="${!!seduta.ditaFatta}">${seduta.ditaFatta ? '✓ Fatto' : 'Fatto'}</button>
      </div>
    </div>`;
  }

  function htmlSettimana(stato) {
    const lun = lunediDi(oggiISO());
    const recenti = [...(stato.sedute || [])].sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 8);
    if (!recenti.length) return '';
    return `<section class="sezione" aria-labelledby="t-sedute"><h2 id="t-sedute">Le tue sedute</h2>
      <ul class="lista-sedute">${recenti.map((s) => `<li class="${s.data >= lun ? 'questa' : ''}">
        <span class="sigla-seduta piccola">${esc(s.tipo)}</span>
        <span>${esc(formattaGiorno(s.data))} · ${esc(NOMI_SEDUTA[s.tipo] || s.tipo)}${s.versione && s.versione !== 'piena' ? ` (${esc(VERSIONI[s.versione].nome.toLowerCase())})` : ''}
          <small>${s.forma ? `forma ${s.forma}/5` : ''}${s.termometro ? ` · termometro ${s.termometro}` : ''}${s.dita ? ` · dita: ${esc((PROTOCOLLI[s.dita] || {}).nome || s.dita)}` : ''}${s.durata_min ? ` · ${s.durata_min} min` : ''}</small></span>
        <button type="button" class="btn-icona piccolo" data-azione="cancella-seduta" data-id="${esc(s.id)}" aria-label="Cancella la seduta del ${esc(formattaGiorno(s.data))}">✕</button>
      </li>`).join('')}</ul></section>`;
  }

  function htmlAtleta(stato) {
    const p = stato.profilo;
    const test = [...(stato.test || [])].sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 6);
    const riassunto = p ? [
      p.anno_nascita && `${Number(oggiISO().slice(0, 4)) - p.anno_nascita} anni`,
      p.peso && `${p.peso} kg`,
      p.anni_arrampicata !== '' && p.anni_arrampicata !== null && p.anni_arrampicata !== undefined && `${p.anni_arrampicata} anni di arrampicata`,
      p.sedute_settimana && `${p.sedute_settimana} sedute a settimana`,
      p.grado_flash && `flash fino al ${p.grado_flash}`,
      p.grado_dichiarato && `max dichiarato ${p.grado_dichiarato}`,
    ].filter(Boolean).join(' · ') : '';
    return `<section class="sezione" aria-labelledby="t-atleta"><h2 id="t-atleta">Profilo atleta</h2>
      ${p ? `<p>${esc(riassunto) || 'Compilato.'}</p>${p.infortunio_attuale ? `<p class="avviso">Infortunio in corso: ${esc(p.infortunio_attuale)}</p>` : ''}${p.obiettivo ? `<p class="testo-tenue">Obiettivo: ${esc(p.obiettivo)}</p>` : ''}`
        : '<p class="testo-tenue">Età, peso, anni di arrampicata, sedute a settimana, infortuni: servono a fare proposte su misura. Li vedi solo tu.</p>'}
      <div class="riga-azioni"><button type="button" class="btn ${p ? '' : 'primario'}" data-azione="atleta">${p ? 'Modifica' : 'Compila il profilo'}</button></div>
    </section>
    <section class="sezione" aria-labelledby="t-test"><h2 id="t-test">Test di forza</h2>
      ${test.length ? `<ul class="lista-sedute">${test.map((t) => `<li>
        <span class="sigla-seduta piccola">${t.tipo === 'sosp20' ? '20' : 'P'}</span>
        <span>${esc(formattaGiorno(t.data))} · ${t.tipo === 'sosp20' ? `sospensione 20 mm: <b>${percentualeTest(t)}%</b> del peso` : `pinza${t.braccio ? ` ${t.braccio}` : ''}: <b>${esc(t.zavorra)} kg</b>`}
          <small>${t.tipo === 'sosp20' ? `${esc(t.peso_corpo)} kg ${Number(t.zavorra) >= 0 ? '+' : ''}${esc(t.zavorra)} kg` : ''}${t.nota ? ` · ${esc(t.nota)}` : ''}</small></span>
        <button type="button" class="btn-icona piccolo" data-azione="cancella-test" data-id="${esc(t.id)}" aria-label="Cancella il test del ${esc(formattaGiorno(t.data))}">✕</button>
      </li>`).join('')}</ul>` : '<p class="testo-tenue">Ogni 6–8 settimane: 7 secondi a due braccia sul 20 mm del Beastmaker 1000, zavorra a salire. Si confronta solo con te stesso.</p>'}
      <div class="riga-azioni"><button type="button" class="btn" data-azione="nuovo-test" data-tipo="sosp20">Nuovo test</button></div>
    </section>`;
  }

  function render() {
    const me = dati.getMe();
    if (!me) return;
    if (!dati.haDati()) { main.innerHTML = '<div class="messaggio"><p>Caricamento…</p></div>'; return; }
    const stato = dati.getStato();
    if (vecchio()) {
      main.innerHTML = `<div class="messaggio"><p>Per il Training serve lo script aggiornato nello Sheet (versione ${VERSIONE_TRAINING}; ora è la ${esc(stato.versione || '?')}).</p>
        <a class="btn" href="#/timer">Apri il Timer</a></div>`;
      return;
    }
    const der = dati.getDerivato();
    seduta = leggiSeduta(me.id);
    if (seduta && seduta.data !== oggiISO()) {
      // Seduta di un altro giorno rimasta aperta: si salva da sola (se avevi fatto qualcosa), poi si chiude
      const vecchia = sedutaDaSalvare(seduta, null);
      if (vecchia && !(stato.sedute || []).some((x) => x.id === vecchia.id)) {
        dati.esegui('logSession', { seduta: vecchia });
        toast(`Ho salvato la seduta di ${formattaGiorno(vecchia.data)}, rimasta aperta`, { tipo: 'ok', durata: 4000 });
      }
      scriviSeduta(null);
      seduta = null;
    }
    const piano = pianoOggi({ profilo: stato.profilo, sedute: stato.sedute || [], oggi: oggiISO() });
    main.innerHTML = `<div class="training">
      ${seduta ? htmlSeduta(stato, der) : htmlPiano(stato, piano)}
      ${htmlLivello(stato)}
      ${!stato.profilo && !seduta ? '<p class="avviso">Compila il profilo atleta (in fondo): con età, sedute a settimana e infortuni le proposte sono su misura.</p>' : ''}
      ${htmlSettimana(stato)}
      ${htmlAtleta(stato)}
      <p class="testo-tenue piccolo"><a href="#/schede">Schede degli attrezzi</a> (Beastmaker, pinza, pan Güllich) · per un tabata libero c'è il <a href="#/timer">Timer</a>.</p>
    </div>`;
    seguiConto();
  }

  /* ---------- Azioni ---------- */

  function salva() { scriviSeduta(seduta); }

  function inizia(tipo) {
    const stato = dati.getStato();
    const me = dati.getMe();
    const piano = pianoOggi({ profilo: stato.profilo, sedute: stato.sedute || [], oggi: oggiISO() });
    const composizione = componiSeduta({ tipo, der: dati.getDerivato(), livello: stato.livello });
    seduta = {
      id: nuovoId('q'), utente_id: me.id, data: oggiISO(), inizio: Date.now(), tipo, fase: 'riscaldamento',
      composizione, riscaldati: [], esiti: {}, forma: null, termometro: null, versione: '', versioneScelta: '',
      conDita: tipo === piano.tipo ? piano.dita : ditaPerSeduta({ tipo, profilo: stato.profilo, fase: piano.fase }).dita,
      ditaFacoltative: tipo === piano.tipo ? !!piano.ditaFacoltative : ditaPerSeduta({ tipo, profilo: stato.profilo, fase: piano.fase }).facoltative,
      dita: '', ditaFatta: false,
    };
    salva();
    render();
    main.querySelector('.seduta')?.scrollIntoView({ block: 'start' });
  }

  function vaiPrincipale() {
    const stato = dati.getStato();
    const versione = (main.querySelector('input[name=versione]:checked') || {}).value || seduta.versioneConsigliata || 'piena';
    seduta.versione = versione;
    // La parte principale si ricompone con la versione scelta; il riscaldamento resta quello fatto
    const nuova = componiSeduta({ tipo: seduta.tipo, versione, der: dati.getDerivato(), livello: stato.livello });
    seduta.composizione = { ...seduta.composizione, principale: nuova.principale, progetti: nuova.progetti };
    seduta.fase = 'principale';
    salva();
    render();
  }

  function segnaEsito(id, ok) {
    const b = dati.getDerivato().perId.get(id);
    const sel = main.querySelector(`[data-tentativi="${CSS.escape(id)}"]`);
    const tentativi = Number(sel && sel.value);
    if (!b) return;
    if (!tentativi) { toast('Scegli prima in quanti tentativi.', { tipo: 'errore' }); sel && sel.focus(); return; }
    if (ok) {
      const tipo = b.salitoDaMe ? 'ripetizione' : 'prima';
      dati.esegui('logSend', {
        salita: { id: nuovoId('s'), blocco_id: id, data: oggiISO(), tipo, tentativi, flash: tipo === 'prima' && tentativi === 1, grado_proposto: tipo === 'prima' ? (b.grado || '') : '', nota: '' },
      });
      if (tipo === 'prima') festeggia({ flash: tentativi === 1, benchmark: b.benchmark === true });
      else toast(`🔁 ${nomeBlocco(b)}: ${testoTentativi(tentativi)}`, { tipo: 'ok', durata: 2000 });
    } else {
      dati.esegui('logAttempt', { tentativo: { id: nuovoId('t'), blocco_id: id, data: oggiISO(), tentativi, nota: '' } });
    }
    seduta.esiti[id] = { ok, tentativi };
    salva();
    render();
  }

  async function fineSeduta() {
    const n = Object.keys(seduta.esiti).length;
    const giaOggi = (dati.getStato().sedute || []).some((x) => x.data === seduta.data && x.id !== seduta.id);
    if (giaOggi) {
      if (!(await conferma({ titolo: 'Oggi hai già salvato una seduta', testo: 'Salvarne un\'altra? Se è la stessa, tocca "Annulla la seduta" in fondo: i blocchi segnati restano.', ok: 'Salva un\'altra seduta' }))) return;
    } else if (!n && !seduta.ditaFatta && !(await conferma({ titolo: 'Salvare la seduta senza blocchi segnati?', ok: 'Salva' }))) return;
    dati.esegui('logSession', { seduta: sedutaDaSalvare(seduta, Date.now()) });
    scriviSeduta(null);
    seduta = null;
    toast('Seduta salvata 💪', { tipo: 'ok' });
    render();
    main.scrollTop = 0;
  }

  /* ---------- Recupero: conto alla rovescia salvato nella seduta ---------- */

  /**
   * Parte dentro un tocco (iOS permette l'audio solo così). Come nel Timer il bip suona anche col silenzioso:
   * su iPhone la musica di altre app si ferma finché il recupero non finisce, poi l'audio si libera.
   */
  function avviaConto(secondi, dopo) {
    preparaAudio();
    seduta.recupero = { fine: Date.now() + secondi * 1000, dopo };
  }
  function liberaAudio() {
    if (Date.now() >= bipFinoA) chiudiAudio();
  }

  /** Dopo ogni disegno: fa girare il conto se c'è; se è scaduto mentre eri altrove lo chiude senza suonare. */
  function seguiConto() {
    clearInterval(timerRecupero);
    timerRecupero = 0;
    const r = seduta && seduta.recupero;
    if (r && r.fine <= Date.now()) { seduta.recupero = null; salva(); }
    if (!seduta || !seduta.recupero) { lasciaSpegnere(); liberaAudio(); return; }
    preparaAudio(); // tornando da un'altra pagina (il Timer libera l'audio quando finisce)
    tieniAcceso();
    timerRecupero = setInterval(tickConto, 250);
  }

  /** Il conto nell'intestazione senza ridisegnare la seduta (non si perdono i tentativi scelti nei menu). */
  function mostraConto() {
    const testa = main.querySelector('.seduta-testa');
    if (!testa) return;
    testa.querySelector('.conto-recupero')?.remove();
    testa.insertAdjacentHTML('beforeend', htmlConto(seduta, (id) => dati.getDerivato().perId.get(id)));
    seguiConto();
  }

  function tickConto() {
    const r = seduta && seduta.recupero;
    if (!r) { clearInterval(timerRecupero); return; }
    const resta = Math.ceil((r.fine - Date.now()) / 1000);
    const el = main.querySelector('.conto-recupero [data-campo=tempo]');
    if (resta > 0) { if (el) el.textContent = mmss(resta); return; }
    clearInterval(timerRecupero);
    timerRecupero = 0;
    const inRitardo = Date.now() - r.fine > 5000; // telefono bloccato: al ritorno niente bip vecchi
    seduta.recupero = null;
    salva();
    lasciaSpegnere();
    if (!inRitardo) {
      riprendiAudio();
      bip(BIP.via);
      setTimeout(() => bip(BIP.via), 750);
      navigator.vibrate?.([200, 100, 200]);
      bipFinoA = Date.now() + 1600;
      setTimeout(liberaAudio, 1650);
    } else liberaAudio();
    const box = main.querySelector('.conto-recupero');
    if (box) {
      box.classList.add('via');
      box.innerHTML = '<span class="conto-tempo">Via! 💪</span>';
      setTimeout(() => box.remove(), 3000);
    }
  }

  async function tieniAcceso() {
    if (sveglia || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    sveglia = 'in arrivo';
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (sveglia !== 'in arrivo') { lock.release(); return; } // nel frattempo il conto è finito
      sveglia = lock;
      lock.addEventListener('release', () => { if (sveglia === lock) sveglia = null; });
    } catch (e) { sveglia = null; }
  }
  function lasciaSpegnere() {
    try { if (sveglia && sveglia.release) sveglia.release(); } catch (e) { /* niente */ }
    sveglia = null;
  }
  // Tornando sull'app (lo schermo acceso si perde andando in secondo piano)
  const alRitorno = () => {
    if (document.visibilityState !== 'visible' || !seduta || !seduta.recupero) return;
    riprendiAudio();
    tieniAcceso();
    tickConto();
  };
  document.addEventListener('visibilitychange', alRitorno);

  async function profiloAtleta() {
    const stato = dati.getStato();
    const p = stato.profilo || {};
    const dlg = $('#dlg-atleta');
    const { azione, valori } = await apriModulo(dlg, {
      valori: {
        anno_nascita: p.anno_nascita || '', sesso: p.sesso || '', peso: p.peso || '', altezza: p.altezza || '', apertura: p.apertura || '',
        anni_arrampicata: p.anni_arrampicata ?? '', anni_allenamento: p.anni_allenamento ?? '', sedute_settimana: p.sedute_settimana || 2,
        infortunio_attuale: p.infortunio_attuale || '', infortuni_passati: p.infortuni_passati || '', obiettivo: p.obiettivo || '', grado_dichiarato: p.grado_dichiarato || '', grado_flash: p.grado_flash || '',
      },
      prepara: (form) => {
        const sel = form.elements.grado_dichiarato;
        if (!sel.options.length) sel.innerHTML = opzioniGradi('Non so');
        sel.value = p.grado_dichiarato || '';
        const selFlash = form.elements.grado_flash;
        if (!selFlash.options.length) selFlash.innerHTML = opzioniGradi('Non so');
        selFlash.value = p.grado_flash || '';
      },
      valida: (v) => {
        const errori = [];
        const anno = Number(oggiISO().slice(0, 4));
        if (v.anno_nascita && !(Number(v.anno_nascita) >= 1930 && Number(v.anno_nascita) <= anno - 10)) errori.push('Anno di nascita non valido.');
        if (v.peso && !(Number(String(v.peso).replace(',', '.')) >= 30 && Number(String(v.peso).replace(',', '.')) <= 160)) errori.push('Peso tra 30 e 160 kg.');
        return errori;
      },
    });
    if (azione !== 'ok') return;
    const num = (x) => (x === '' ? '' : Number(String(x).replace(',', '.')));
    dati.esegui('saveProfile', {
      profilo: {
        anno_nascita: num(valori.anno_nascita), sesso: valori.sesso, peso: num(valori.peso), altezza: num(valori.altezza), apertura: num(valori.apertura),
        anni_arrampicata: num(valori.anni_arrampicata), anni_allenamento: num(valori.anni_allenamento), sedute_settimana: num(valori.sedute_settimana),
        infortunio_attuale: valori.infortunio_attuale.trim(), infortuni_passati: valori.infortuni_passati.trim(), obiettivo: valori.obiettivo.trim(),
        grado_dichiarato: valori.grado_dichiarato, grado_flash: valori.grado_flash,
      },
    });
    toast('Profilo atleta salvato', { tipo: 'ok' });
  }

  async function nuovoTest(tipo) {
    const stato = dati.getStato();
    const dlg = $('#dlg-test');
    const { azione, valori } = await apriModulo(dlg, {
      valori: { tipo, data: oggiISO(), peso_corpo: (stato.profilo && stato.profilo.peso) || '', zavorra: '', braccio: '', nota: '' },
      prepara: (form) => {
        form.elements.data.max = oggiISO();
        const aggiorna = () => {
          const pinza = form.elements.tipo.value === 'pinza';
          form.querySelector('[data-campo=braccio]').hidden = !pinza;
          form.querySelector('[data-campo=etichetta-carico]').textContent = pinza ? 'Carico sollevato (kg)' : 'Zavorra (kg; negativa se alleggerito)';
        };
        form.elements.tipo.onchange = aggiorna;
        aggiorna();
      },
      valida: (v) => {
        const errori = [];
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.data)) errori.push('Inserisci la data.');
        if (!(Number(String(v.peso_corpo).replace(',', '.')) >= 30)) errori.push('Scrivi il tuo peso.');
        if (v.zavorra === '' || !Number.isFinite(Number(String(v.zavorra).replace(',', '.')))) errori.push('Scrivi il carico.');
        return errori;
      },
    });
    if (azione !== 'ok') return;
    const num = (x) => Number(String(x).replace(',', '.'));
    dati.esegui('logTest', {
      test: { id: nuovoId('f'), data: valori.data, tipo: valori.tipo, peso_corpo: num(valori.peso_corpo), zavorra: num(valori.zavorra), braccio: valori.tipo === 'pinza' ? valori.braccio : '', nota: valori.nota.trim() },
    });
    toast('Test salvato', { tipo: 'ok' });
  }

  main.addEventListener('change', (e) => {
    if (!seduta) return;
    if (e.target.name === 'versione') {
      seduta.versioneScelta = e.target.value;
      salva();
    } else if (e.target.id === 'sel-dita') {
      seduta.dita = e.target.value;
      salva();
      render();
    }
  });

  function aggiornaConsiglio() {
    const consigliata = versioneConsigliata({ forma: seduta.forma });
    seduta.versioneConsigliata = consigliata;
    seduta.versioneScelta = consigliata;
  }

  main.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-azione]');
    if (!el) return;
    switch (el.dataset.azione) {
      case 'inizia': inizia(el.dataset.tipo); break;
      case 'annulla-seduta':
        if (await conferma({ titolo: 'Annullare la seduta?', testo: 'I blocchi già segnati restano nel diario.', ok: 'Annulla seduta', pericolo: true })) {
          scriviSeduta(null); seduta = null; render();
        }
        break;
      case 'riscaldato': {
        e.preventDefault();
        const id = el.dataset.id;
        const der = dati.getDerivato();
        const fatto = !seduta.riscaldati.includes(id);
        seduta.riscaldati = fatto ? [...seduta.riscaldati, id] : seduta.riscaldati.filter((x) => x !== id);
        if (fatto) {
          // Parte il recupero: dipende da quanto era facile per te; dopo l'ultimo, la pausa prima della parte principale
          const ordine = seduta.composizione.riscaldamento.filter((x) => der.perId.has(x));
          const dopo = prossimoRiscaldamento(ordine, seduta.riscaldati, id);
          avviaConto(dopo ? recuperoRiscaldamento({ b: der.perId.get(id), livello: dati.getStato().livello }) : RECUPERO_FINE_RISCALDAMENTO, dopo || 'principale');
        } else seduta.recupero = null;
        salva(); render();
        break;
      }
      case 'pre': {
        const id = el.dataset.id;
        const pre = seduta.pre || [];
        seduta.pre = pre.includes(id) ? pre.filter((x) => x !== id) : [...pre, id];
        salva(); render();
        break;
      }
      case 'pre-apri': // il clic arriva prima che si apra o chiuda: ricordo cosa hai scelto tu
        seduta.preAperta = !el.parentElement.open;
        salva();
        break;
      case 'recupero-piu':
        if (seduta.recupero) { seduta.recupero.fine += 30000; salva(); tickConto(); }
        break;
      case 'recupero-salta':
        seduta.recupero = null;
        salva();
        mostraConto();
        break;
      case 'vai-termometro': seduta.fase = 'termometro'; salva(); render(); break;
      case 'forma': seduta.forma = Number(el.dataset.valore); aggiornaConsiglio(); salva(); render(); break;
      case 'vai-principale': vaiPrincipale(); break;
      case 'esito': segnaEsito(el.dataset.id, el.dataset.ok === '1'); break;
      case 'recupero':
        avviaConto(Number(el.dataset.secondi), 'blocco');
        salva();
        mostraConto();
        break;
      case 'apri-timer': {
        const pr = PROTOCOLLI[el.dataset.id];
        seduta.dita = el.dataset.id;
        salva();
        try {
          localStorage.setItem(K_TIMER, JSON.stringify(el.dataset.round ? { ...pr.timer, round: Number(el.dataset.round) } : pr.timer));
          localStorage.setItem(K_TIMER_BLOCCHI, '0');
        } catch (err) { /* niente */ }
        location.hash = '#/timer';
        break;
      }
      case 'dita-fatta':
        seduta.ditaFatta = !seduta.ditaFatta;
        if (!seduta.dita) { const sel = main.querySelector('#sel-dita'); seduta.dita = sel ? sel.value : (el.dataset.id || ''); }
        salva(); render();
        break;
      case 'fine-seduta': fineSeduta(); break;
      case 'atleta': profiloAtleta(); break;
      case 'nuovo-test': nuovoTest(el.dataset.tipo || 'sosp20'); break;
      case 'cancella-seduta':
        if (await conferma({ titolo: 'Cancellare questa seduta?', testo: 'Le salite segnate restano.', ok: 'Cancella', pericolo: true })) dati.esegui('deleteSession', { id: el.dataset.id });
        break;
      case 'cancella-test':
        if (await conferma({ titolo: 'Cancellare questo test?', ok: 'Cancella', pericolo: true })) dati.esegui('deleteTest', { id: el.dataset.id });
        break;
      default:
    }
  });

  render();
  return {
    aggiorna() {
      // Mentre scrivi i tentativi non ridisegnare tutto (perderesti la scelta nei menu)
      if (main.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return;
      render();
    },
    smonta() {
      clearInterval(timerRecupero);
      lasciaSpegnere();
      if (!seduta || !seduta.recupero) { bipFinoA = 0; chiudiAudio(); } // a conto aperto l'audio resta pronto per il bip
      document.removeEventListener('visibilitychange', alRitorno);
    },
  };
}
