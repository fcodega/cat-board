/**
 * Utenti (solo admin): crea un utente, imposta o cambia un PIN, manda l'invito.
 * Il PIN va al server subito e non passa dalla coda offline: senza rete non si può fare.
 */
import * as dati from '../dati.js';
import {
  versioneAlmeno, VERSIONE_GESTIONE_UTENTI, erroriNuovoUtente, erroriPin, nomeUtentePulito, testoInvito,
} from '../logica.js';
import { $, esc, impostaHeader, apriModulo, toast } from '../ui.js';

/** Link dell'app da mettere nell'invito (senza ?mock, #/… o index.html). */
const urlApp = () => new URL('./', location.href).href;

/** Mostra il messaggio da mandare: "Invia" apre la condivisione del telefono, o lo copia. */
function mostraInvito(titolo, testo) {
  const dlg = $('#dlg-invito');
  $('#dlg-invito-titolo').textContent = titolo;
  dlg.querySelector('[data-campo=testo]').textContent = testo;
  const invia = dlg.querySelector('[data-azione=invia]');
  // La condivisione va chiesta dentro il tocco stesso (iOS la rifiuta se arriva dopo)
  invia.onclick = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text: testo });
        dlg.close();
      } catch (e) { /* condivisione annullata: il dialog resta aperto */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(testo);
      toast('Messaggio copiato: incollalo in WhatsApp.', { tipo: 'ok' });
      dlg.close();
    } catch (e) {
      toast('Non riesco a copiarlo: selezionalo e copialo a mano.', { tipo: 'errore', durata: 5000 });
    }
  };
  dlg.showModal();
}

export function monta(main) {
  impostaHeader({ titolo: 'Utenti', indietro: '#/profilo' });
  let occupato = false;

  function render() {
    const me = dati.getMe();
    if (!me) return;
    if (!me.admin) {
      main.innerHTML = `<div class="messaggio"><p>Gli utenti li gestisce solo l'admin.</p>
        <a class="btn" href="#/profilo">Torna al profilo</a></div>`;
      return;
    }
    if (!dati.haDati()) {
      main.innerHTML = '<div class="messaggio"><p>Caricamento…</p></div>';
      return;
    }
    const stato = dati.getStato();
    const attivo = versioneAlmeno(stato.versione, VERSIONE_GESTIONE_UTENTI);
    const spento = attivo && !occupato ? '' : 'disabled';
    const utenti = [...stato.utenti].sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
    const senzaPin = utenti.filter((u) => u.senza_pin).length;
    main.innerHTML = `
      <div class="utenti">
        ${attivo ? '' : `<p class="avviso" data-campo="vecchio">Per creare utenti e cambiare i PIN da qui va aggiornato lo script
          nello Sheet (versione ${VERSIONE_GESTIONE_UTENTI}; ora è la ${esc(stato.versione || '?')}). Fino ad allora usa il menu
          <b>🐱 Cat Climbing</b> dello Sheet.</p>`}
        <div class="utenti-testa">
          <p class="testo-tenue">${utenti.length} ${utenti.length === 1 ? 'utente' : 'utenti'}${senzaPin ? ` · ${senzaPin} senza PIN` : ''}</p>
          <button type="button" class="btn primario" data-azione="nuovo" ${spento}>Nuovo utente</button>
        </div>
        <ul class="lista-utenti">
          ${utenti.map((u) => `<li data-utente="${esc(u.id)}">
            <span class="avatar piccolo" aria-hidden="true">${esc(u.nome.slice(0, 1).toUpperCase())}</span>
            <span class="utente-chi">
              <b>${esc(u.nome)}</b>${u.id === me.id ? ' <span class="testo-tenue">(tu)</span>' : ''}
              ${u.admin ? '<span class="badge admin">Admin</span>' : ''}
              ${u.senza_pin ? '<span class="badge senza-pin" title="Non può entrare finché non ha un PIN">Senza PIN</span>' : ''}
            </span>
            <button type="button" class="btn" data-azione="pin" data-id="${esc(u.id)}" ${spento}
              aria-label="${u.senza_pin ? 'Imposta' : 'Cambia'} il PIN di ${esc(u.nome)}">${u.senza_pin ? 'Imposta PIN' : 'Cambia PIN'}</button>
          </li>`).join('')}
        </ul>
        <p class="testo-tenue nota">I nuovi utenti non sono admin. Per togliere qualcuno elimina la sua riga
          nella scheda <code>utenti</code> dello Sheet.</p>
      </div>`;
  }

  /**
   * Apre il modulo finché il server accetta o si annulla. Se il server rifiuta (o manca la rete)
   * il modulo si riapre con i valori scritti e l'errore.
   */
  async function conServer({ dlg, valori, prepara, valida, invia, attesa }) {
    let errore = '';
    for (;;) {
      const esito = await apriModulo(dlg, {
        valori,
        valida,
        prepara: (form) => {
          if (prepara) prepara(form);
          if (errore) form.querySelector('.errori').textContent = errore;
        },
      });
      if (esito.azione !== 'ok') return null;
      valori = esito.valori;
      occupato = true;
      render();
      const chiudiAttesa = toast(attesa, { durata: 0 });
      try {
        return { risposta: await invia(valori), valori };
      } catch (e) {
        if (e.codice === 'TOKEN_NON_VALIDO') return null; // si torna al login
        errore = e.message;
      } finally {
        chiudiAttesa();
        occupato = false;
        render();
      }
    }
  }

  async function nuovoUtente() {
    const fatto = await conServer({
      dlg: $('#dlg-utente'),
      valori: { nome: '', pin: '' },
      valida: (v) => erroriNuovoUtente(v, dati.getStato().utenti),
      invia: (v) => dati.eseguiOnline('createUser', { nome: nomeUtentePulito(v.nome), pin: v.pin.trim() }),
      attesa: 'Creo l\'utente…',
    });
    if (!fatto) return;
    const { nome } = fatto.risposta.utente;
    mostraInvito(`${nome} può entrare`, testoInvito({ nome, pin: fatto.valori.pin.trim(), url: urlApp() }));
  }

  async function cambiaPin(id) {
    const me = dati.getMe();
    const u = dati.getStato().utenti.find((x) => x.id === id);
    if (!u) return;
    const io = u.id === me.id;
    const fatto = await conServer({
      dlg: $('#dlg-pin'),
      valori: { pin: '' },
      prepara: (form) => {
        $('#dlg-pin-titolo').textContent = `${u.senza_pin ? 'PIN' : 'Nuovo PIN'} di ${u.nome}`;
        form.querySelector('[data-campo=chi]').textContent = io
          ? 'Resti collegato su questo telefono; sugli altri dovrai entrare col PIN nuovo.'
          : u.senza_pin
            ? 'Finché non ha un PIN non può entrare.'
            : `${u.nome} verrà scollegato da tutti i suoi telefoni e dovrà entrare col PIN nuovo.`;
      },
      valida: (v) => erroriPin(v.pin),
      invia: (v) => dati.eseguiOnline('setPin', { utente_id: u.id, pin: v.pin.trim() }),
      attesa: 'Salvo il PIN…',
    });
    if (!fatto) return;
    if (io) {
      toast('PIN cambiato.', { tipo: 'ok' });
      return;
    }
    const pin = fatto.valori.pin.trim();
    mostraInvito(u.senza_pin ? `${u.nome} può entrare` : `PIN di ${u.nome} cambiato`,
      testoInvito({ nome: u.nome, pin, url: urlApp(), nuovo: !!u.senza_pin }));
  }

  main.addEventListener('click', (e) => {
    const el = e.target.closest('[data-azione]');
    if (!el || el.disabled) return;
    if (el.dataset.azione === 'nuovo') nuovoUtente();
    else if (el.dataset.azione === 'pin') cambiaPin(el.dataset.id);
  });

  render();
  return { aggiorna: render };
}
