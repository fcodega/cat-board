import * as dati from '../dati.js';
import { CONFIGURATO, MOCK } from '../api.js';
import { $ } from '../ui.js';

export function monta(main, _parametri, { messaggio = '' } = {}) {
  const ultimoNome = (dati.getMe() || {}).nome || '';
  main.innerHTML = `
    <section class="login">
      <div class="login-logo" aria-hidden="true">🐱</div>
      <h1>Cat Climbing</h1>
      <p class="login-sotto">Il pannello di casa, in tasca.</p>
      ${!CONFIGURATO ? `<p class="avviso">Backend non ancora configurato: inserisci l'URL della Web App in
        <code>config.js</code> (vedi README). Per provare l'app senza backend apri la <a href="?mock#/login">demo</a>.</p>` : ''}
      ${MOCK ? `<p class="avviso">Modalità demo: i dati restano solo su questo dispositivo.<br>
        Utenti: <b>Francesco</b> (admin) PIN 1234 · <b>Marco</b> 1111 · <b>Giulia</b> 2222</p>` : ''}
      <form class="modulo" id="f-login">
        <label for="login-nome">Nome</label>
        <input id="login-nome" name="username" autocomplete="username" autocapitalize="none" autocorrect="off"
          spellcheck="false" required enterkeyhint="next" value="">
        <label for="login-pin">PIN</label>
        <input id="login-pin" name="password" type="password" inputmode="numeric" pattern="[0-9]{4,6}"
          minlength="4" maxlength="6" autocomplete="current-password" required enterkeyhint="go">
        <p class="errore" id="login-errore" role="alert"></p>
        <button class="btn primario grande" type="submit" id="login-invia">Entra</button>
      </form>
      <p class="nota">Non hai un account? Chiedilo all'admin del pannello.</p>
    </section>`;

  const form = $('#f-login', main);
  const nome = $('#login-nome', main);
  const pin = $('#login-pin', main);
  const errore = $('#login-errore', main);
  const invia = $('#login-invia', main);
  nome.value = ultimoNome;
  errore.textContent = messaggio;
  (ultimoNome ? pin : nome).focus();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errore.textContent = '';
    if (!/^\d{4,6}$/.test(pin.value.trim())) {
      errore.textContent = 'Il PIN è di 4-6 cifre.';
      pin.focus();
      return;
    }
    if (!form.reportValidity()) return;
    invia.disabled = true;
    invia.textContent = 'Accesso…';
    try {
      await dati.login(nome.value.trim(), pin.value.trim());
      location.replace('#/blocchi');
    } catch (ex) {
      errore.textContent = ex.message;
      pin.value = '';
      pin.focus();
    } finally {
      invia.disabled = false;
      invia.textContent = 'Entra';
    }
  });
  return {};
}
