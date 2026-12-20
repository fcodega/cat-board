/**
 * Foto del pannello con le prese disegnate sopra (SVG), zoom e spostamento.
 *
 *  - un dito: sposta (se ingrandito) / tocca una presa
 *  - due dita: pinch-zoom intorno al punto tra le dita
 *  - rotellina del mouse: zoom (comodo per mappare da PC)
 *  - pulsanti + − ⤢
 *
 * Le prese hanno coordinate in percentuale della foto (x%, y%), quindi
 * funzionano a qualsiasi dimensione dello schermo.
 *
 * modalita:
 *  'vista'    mostra solo le prese del blocco (stati); se la foto non è ingrandita,
 *             uno swipe orizzontale chiama onSwipe('avanti' | 'indietro')
 *  'modifica' mostra tutte le prese mappate; tocco su una presa → onTapPresa(id)
 *  'mappa'    admin: tocco a vuoto → onTapVuoto(x,y); tocco su presa → onTapPresa(id);
 *             la presa selezionata si può trascinare (onFineTrascina(id,x,y))
 */
const ZOOM_MAX = 6;
const SOGLIA_TAP_PX = 10;
const DURATA_TAP_MS = 600;
export const SOGLIA_SWIPE_PX = 60;
export const DURATA_SWIPE_MS = 700;

/** Gesto orizzontale veloce e deciso? Restituisce 'avanti' (verso sinistra), 'indietro' o null. */
export function direzioneSwipe(dx, dy, ms) {
  if (ms > DURATA_SWIPE_MS || Math.abs(dx) < SOGLIA_SWIPE_PX || Math.abs(dx) < 1.5 * Math.abs(dy)) return null;
  return dx < 0 ? 'avanti' : 'indietro';
}

function aspettoSalvato() {
  try {
    return Number(localStorage.getItem('cb.aspetto')) || 0.75;
  } catch (e) {
    return 0.75;
  }
}

export class Pannello {
  constructor(el, opz) {
    this.el = el;
    this.opz = { modalita: 'vista', raggio: 2.6, ...opz };
    this.prese = [];
    this.stati = new Map();
    this.selezionata = null;
    this.aspetto = aspettoSalvato(); // larghezza / altezza della foto
    this.s = 1;
    this.tx = 0;
    this.ty = 0;
    this.bw = 0; // dimensioni della foto a zoom 1
    this.bh = 0;
    this.cw = 0;
    this.ch = 0;
    this.puntatori = new Map();
    this.gesto = null;
    this.raf = 0;

    el.classList.add('pannello', `pannello-${this.opz.modalita}`);
    el.innerHTML = `
      <div class="pannello-stage">
        <img alt="Foto del pannello" draggable="false" decoding="async">
        <svg class="pannello-svg" aria-hidden="true" preserveAspectRatio="none">
          <g class="g-ombre"></g><g class="g-libere"></g><g class="g-anelli"></g><g class="g-sel"></g>
        </svg>
      </div>
      <p class="pannello-errore" hidden></p>
      <div class="pannello-zoom">
        <button type="button" data-zoom="in" aria-label="Ingrandisci">+</button>
        <button type="button" data-zoom="out" aria-label="Rimpicciolisci">−</button>
        <button type="button" data-zoom="reset" aria-label="Adatta allo schermo">⤢</button>
      </div>`;
    this.stage = el.querySelector('.pannello-stage');
    this.img = el.querySelector('img');
    this.svg = el.querySelector('svg');
    this.g = {
      ombre: el.querySelector('.g-ombre'),
      libere: el.querySelector('.g-libere'),
      anelli: el.querySelector('.g-anelli'),
      sel: el.querySelector('.g-sel'),
    };

    this.img.addEventListener('load', () => {
      const a = this.img.naturalWidth / this.img.naturalHeight;
      if (a && Math.abs(a - this.aspetto) > 0.0005) {
        this.aspetto = a;
        try { localStorage.setItem('cb.aspetto', String(a)); } catch (e) { /* niente */ }
        this.bw = 0;
        this.adatta();
        this.disegna();
      }
    });
    this.img.addEventListener('error', () => {
      const err = el.querySelector('.pannello-errore');
      err.textContent = `Foto del pannello non trovata (${this.opz.src}). Controlla FOTO_PANNELLO in config.js.`;
      err.hidden = false;
    });
    this.img.src = this.opz.src;

    this.giu = this.giu.bind(this);
    this.muovi = this.muovi.bind(this);
    this.su = this.su.bind(this);
    this.rotella = this.rotella.bind(this);
    el.addEventListener('pointerdown', this.giu);
    el.addEventListener('pointermove', this.muovi);
    el.addEventListener('pointerup', this.su);
    el.addEventListener('pointercancel', this.su);
    el.addEventListener('wheel', this.rotella, { passive: false });
    // Safari iOS: blocca il suo zoom della pagina sul pannello
    el.addEventListener('gesturestart', (e) => e.preventDefault());
    el.querySelector('.pannello-zoom').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      this.liscio();
      if (b.dataset.zoom === 'in') this.zoomA(1.6);
      else if (b.dataset.zoom === 'out') this.zoomA(1 / 1.6);
      else this.reimposta();
    });

    this.ro = new ResizeObserver(() => this.adatta());
    this.ro.observe(el);
    this.adatta();
  }

  /* ---------- API ---------- */

  setPrese(prese) {
    this.prese = prese.map((p) => ({ id: p.id, x: p.x, y: p.y }));
    this.disegna();
  }

  /** Mappa id presa → tipo (partenza, mano, top). */
  setStati(stati) {
    this.stati = stati;
    this.disegna();
  }

  setSelezionata(id) {
    this.selezionata = id;
    this.disegna();
  }

  reimposta() {
    this.s = 1;
    this.limita();
    this.applica();
  }

  distruggi() {
    this.ro.disconnect();
    cancelAnimationFrame(this.raf);
  }

  /* ---------- Geometria ---------- */

  adatta() {
    const cw = this.el.clientWidth;
    const ch = this.el.clientHeight;
    if (!cw || !ch) return;
    let centro = null;
    if (this.bw && this.s > 1) {
      centro = {
        x: (this.cw / 2 - this.tx) / (this.bw * this.s),
        y: (this.ch / 2 - this.ty) / (this.bh * this.s),
      };
    }
    this.cw = cw;
    this.ch = ch;
    this.bw = Math.min(cw, ch * this.aspetto);
    this.bh = this.bw / this.aspetto;
    this.stage.style.width = `${this.bw}px`;
    this.stage.style.height = `${this.bh}px`;
    if (centro) {
      this.tx = cw / 2 - centro.x * this.bw * this.s;
      this.ty = ch / 2 - centro.y * this.bh * this.s;
    } else {
      this.s = 1;
    }
    this.limita();
    this.applica(true);
  }

  limita() {
    const w = this.bw * this.s;
    const h = this.bh * this.s;
    this.tx = w <= this.cw ? (this.cw - w) / 2 : Math.min(0, Math.max(this.cw - w, this.tx));
    this.ty = h <= this.ch ? (this.ch - h) / 2 : Math.min(0, Math.max(this.ch - h, this.ty));
  }

  applica(subito = false) {
    const esegui = () => {
      this.raf = 0;
      this.stage.style.transform = `translate(${this.tx}px, ${this.ty}px) scale(${this.s})`;
      this.aggiornaTratti();
      this.el.classList.toggle('zoomato', this.s > 1.01);
    };
    if (subito) {
      cancelAnimationFrame(this.raf);
      esegui();
    } else if (!this.raf) {
      this.raf = requestAnimationFrame(esegui);
    }
  }

  liscio() {
    this.stage.classList.add('liscio');
    clearTimeout(this.timerLiscio);
    this.timerLiscio = setTimeout(() => this.stage.classList.remove('liscio'), 260);
  }

  zoomA(fattore, px = this.cw / 2, py = this.ch / 2) {
    const s = Math.min(ZOOM_MAX, Math.max(1, this.s * fattore));
    this.tx = px - (px - this.tx) * (s / this.s);
    this.ty = py - (py - this.ty) * (s / this.s);
    this.s = s;
    this.limita();
    this.applica();
  }

  /** Coordinate schermo → percentuali sulla foto. */
  aPercento(clientX, clientY) {
    const r = this.el.getBoundingClientRect();
    return {
      x: ((clientX - r.left - this.tx) / this.s / this.bw) * 100,
      y: ((clientY - r.top - this.ty) / this.s / this.bh) * 100,
    };
  }

  /** Presa più vicina al punto toccato (entro una soglia in pixel). */
  presaVicina(clientX, clientY) {
    const r = this.el.getBoundingClientRect();
    const px = clientX - r.left;
    const py = clientY - r.top;
    const scala = (this.bw * this.s) / 100;
    const soglia = Math.max(this.opz.raggio * scala * 1.15, 22);
    let migliore = null;
    let min = Infinity;
    for (const p of this.prese) {
      if (this.opz.modalita === 'vista' && !this.stati.has(p.id)) continue;
      const hx = this.tx + (p.x / 100) * this.bw * this.s;
      const hy = this.ty + (p.y / 100) * this.bh * this.s;
      const d = Math.hypot(hx - px, hy - py);
      if (d < soglia && d < min) {
        min = d;
        migliore = p;
      }
    }
    return migliore;
  }

  /* ---------- Disegno ---------- */

  disegna() {
    const H = 100 / this.aspetto; // la viewBox è larga 100 unità = 100% della foto
    this.svg.setAttribute('viewBox', `0 0 100 ${H}`);
    const r = this.opz.raggio;
    const m = this.opz.modalita;
    const parti = { ombre: '', libere: '', anelli: '', sel: '' };
    for (const p of this.prese) {
      const tipo = this.stati.get(p.id);
      if (m === 'vista' && !tipo) continue;
      const cx = p.x.toFixed(3);
      const cy = ((p.y * H) / 100).toFixed(3);
      const cerchio = (cls = '', raggio = r) => `<circle${cls ? ` class="${cls}"` : ''} cx="${cx}" cy="${cy}" r="${raggio}"/>`;
      if (m === 'mappa') {
        if (p.id === this.selezionata) {
          parti.sel += cerchio('c-sel', r * 1.15) + cerchio('c-punto', r * 0.14);
        } else {
          parti.ombre += cerchio();
          parti.anelli += cerchio('c-mappa') + cerchio('c-punto', r * 0.12);
        }
      } else if (tipo) {
        parti.ombre += cerchio();
        parti.anelli += cerchio(`c-${tipo}`);
      } else {
        parti.libere += cerchio('', r * 0.85);
      }
    }
    for (const k of Object.keys(parti)) this.g[k].innerHTML = parti[k];
    this.aggiornaTratti();
  }

  /** Spessore dei cerchi costante in pixel, a qualsiasi zoom. */
  aggiornaTratti() {
    if (!this.bw) return;
    const u = 100 / (this.bw * this.s); // unità SVG per pixel sullo schermo
    this.g.ombre.setAttribute('stroke-width', (5.5 * u).toFixed(4));
    this.g.anelli.setAttribute('stroke-width', (3 * u).toFixed(4));
    this.g.libere.setAttribute('stroke-width', (1.5 * u).toFixed(4));
    this.g.sel.setAttribute('stroke-width', (4 * u).toFixed(4));
  }

  /* ---------- Gesti ---------- */

  giu(e) {
    if (e.target.closest('.pannello-zoom')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { this.el.setPointerCapture(e.pointerId); } catch (err) { /* niente */ }
    this.puntatori.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.puntatori.size === 1) {
      this.gesto = {
        tipo: 'forse-tap', x0: e.clientX, y0: e.clientY, t0: performance.now(), tx0: this.tx, ty0: this.ty, s0: this.s,
      };
      if (this.opz.modalita === 'mappa' && this.selezionata) {
        const p = this.presaVicina(e.clientX, e.clientY);
        if (p && p.id === this.selezionata) {
          const pt = this.aPercento(e.clientX, e.clientY);
          this.gesto.trascina = { presa: p, dx: p.x - pt.x, dy: p.y - pt.y };
        }
      }
    } else if (this.puntatori.size === 2) {
      const [a, b] = [...this.puntatori.values()];
      const r = this.el.getBoundingClientRect();
      this.gesto = {
        tipo: 'pinch',
        d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        m0: { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top },
        s0: this.s,
        tx0: this.tx,
        ty0: this.ty,
      };
    }
  }

  muovi(e) {
    if (!this.puntatori.has(e.pointerId)) return;
    this.puntatori.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = this.gesto;
    if (!g) return;
    if (g.tipo === 'pinch') {
      if (this.puntatori.size < 2) return;
      const [a, b] = [...this.puntatori.values()];
      const r = this.el.getBoundingClientRect();
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const m = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
      const s = Math.min(ZOOM_MAX, Math.max(1, (g.s0 * d) / g.d0));
      // Il punto della foto che stava sotto le dita resta sotto le dita
      const fx = (g.m0.x - g.tx0) / g.s0;
      const fy = (g.m0.y - g.ty0) / g.s0;
      this.s = s;
      this.tx = m.x - fx * s;
      this.ty = m.y - fy * s;
      this.limita();
      this.applica();
      return;
    }
    const dx = e.clientX - g.x0;
    const dy = e.clientY - g.y0;
    if (g.tipo === 'forse-tap' && Math.hypot(dx, dy) > SOGLIA_TAP_PX) {
      g.tipo = g.trascina ? 'trascina' : 'pan';
    }
    if (g.tipo === 'pan') {
      this.tx = g.tx0 + dx;
      this.ty = g.ty0 + dy;
      this.limita();
      this.applica();
    } else if (g.tipo === 'trascina') {
      const pt = this.aPercento(e.clientX, e.clientY);
      const p = g.trascina.presa;
      p.x = Math.min(100, Math.max(0, pt.x + g.trascina.dx));
      p.y = Math.min(100, Math.max(0, pt.y + g.trascina.dy));
      this.disegna();
    }
  }

  su(e) {
    if (!this.puntatori.has(e.pointerId)) return;
    this.puntatori.delete(e.pointerId);
    const g = this.gesto;
    if (!g) return;
    if (g.tipo === 'pinch') {
      if (this.puntatori.size === 1) {
        // Resta un dito: si continua a spostare senza salti
        const [p] = [...this.puntatori.values()];
        this.gesto = { tipo: 'pan', x0: p.x, y0: p.y, tx0: this.tx, ty0: this.ty };
      } else if (this.puntatori.size === 0) {
        this.gesto = null;
      }
      return;
    }
    if (this.puntatori.size > 0) return;
    this.gesto = null;
    if (e.type === 'pointercancel') return;
    if (g.tipo === 'trascina') {
      const p = g.trascina.presa;
      if (this.opz.onFineTrascina) this.opz.onFineTrascina(p.id, p.x, p.y);
    } else if (g.tipo === 'forse-tap' && performance.now() - g.t0 < DURATA_TAP_MS) {
      this.tap(e.clientX, e.clientY);
    } else if (g.tipo === 'pan' && g.s0 <= 1.01 && this.opz.onSwipe) {
      // A foto intera lo spostamento non fa nulla: un gesto orizzontale cambia blocco
      const dir = direzioneSwipe(e.clientX - g.x0, e.clientY - g.y0, performance.now() - g.t0);
      if (dir) this.opz.onSwipe(dir);
    }
  }

  tap(clientX, clientY) {
    const p = this.presaVicina(clientX, clientY);
    if (p) {
      if (this.opz.onTapPresa) this.opz.onTapPresa(p.id);
      return;
    }
    const pt = this.aPercento(clientX, clientY);
    if (pt.x >= 0 && pt.x <= 100 && pt.y >= 0 && pt.y <= 100 && this.opz.onTapVuoto) {
      this.opz.onTapVuoto(pt.x, pt.y);
    }
  }

  rotella(e) {
    e.preventDefault();
    const r = this.el.getBoundingClientRect();
    const unita = e.deltaMode === 1 ? 0.05 : 0.0015;
    this.zoomA(Math.exp(-e.deltaY * unita), e.clientX - r.left, e.clientY - r.top);
  }
}
