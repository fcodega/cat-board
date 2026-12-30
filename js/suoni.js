/**
 * Suoni dei timer (Timer e recupero della seduta). L'audio si prepara dentro un tocco: iOS lo permette solo così.
 */

/*
 * Bip: onda quadra a volume quasi pieno e costante (non sfumato), tra 1 e 2 kHz, dove l'altoparlante
 * del telefono rende di più. Misurati in Edge con un filtro che imita l'altoparlante: da 15 a 31 dB
 * sopra i bip di prima (sinusoidi sfumate, quella del riposo a 440 Hz si sentiva appena). Picco 0,8: niente
 * distorsione, purché due bip non si sovrappongano (vedi tick in viste/timer.js).
 */
const VOLUME = 0.85;
export const BIP = {
  conto: [1500, 0.15], // 3, 2, 1
  lavoro: [2000, 0.5],
  riposo: [1000, 0.5],
  via: [2000, 0.6], // fine del recupero nella seduta
};
let audio = null;
/**
 * `esclusivo` (di base, Timer e recupero della seduta): su iPhone col tipo "playback" i suoni partono anche
 * col silenzioso (iOS 16.4+), ma la musica di altre app si ferma finché non si chiama chiudiAudio.
 * `esclusivo: false` lascia stare la musica, ma in silenzioso su iPhone non suona. Va impostato prima di far
 * partire l'audio.
 */
export function preparaAudio({ esclusivo = true } = {}) {
  try { if (esclusivo && navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* niente */ }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    audio = audio || new AC();
    riprendiAudio();
  } catch (e) { audio = null; }
}
// iOS sospende l'audio se l'app va in secondo piano o arriva una chiamata ("interrupted")
export function riprendiAudio() {
  if (audio && audio.state !== 'running') audio.resume().catch(() => {});
}
export function chiudiAudio() {
  try { if (audio && audio.state === 'running') audio.suspend().catch(() => {}); } catch (e) { /* niente */ }
  try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (e) { /* niente */ }
}
export function bip([freq, durata]) {
  if (!audio) return;
  try {
    const t = audio.currentTime + 0.005;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    // attacco e rilascio di pochi millisecondi: niente "clic", il resto a volume pieno
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(VOLUME, t + 0.005);
    g.gain.setValueAtTime(VOLUME, t + durata - 0.03);
    g.gain.linearRampToValueAtTime(0, t + durata);
    osc.connect(g).connect(audio.destination);
    osc.start(t);
    osc.stop(t + durata + 0.02);
  } catch (e) { /* niente */ }
}
