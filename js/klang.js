// Geräusche: Wind, Luftzüge, Boost und Papier. Alle Klänge liegen fertig gemischt in einer Datei (Herkunft: docs/HERKUNFT.md);
// hier werden sie nur abgespielt, jedes Mal in etwas anderer Höhe, Lautstärke und Richtung, damit sich nichts wiederholt.
import { glatt, mische } from './welt.js';

const DATEI = './klang/geraeusche.m4a';
// Wo welcher Klang in der Datei liegt: Anfang und Länge in Sekunden
const STELLE = {
  karte0: [0.12, 1.75], karte1: [1.99, 1.75], karte2: [3.86, 1.75], karte3: [5.73, 1.75],
  karte4: [7.6, 1.75], falten0: [9.47, 1.7], falten1: [11.29, 1.7], falten2: [13.11, 1.7],
  looping: [14.93, 3.0], schraube: [18.05, 2.8], dreh0: [20.97, 2.1], dreh1: [23.19, 2.1],
  boost: [25.41, 3.6], sturz: [29.13, 8.0], windTief: [37.5, 8], windHoch: [46.12, 8],
};
const VORLAUF = 4.93; // so lange zieht der Sturz an, dann folgt die Ankunft
const zufall = (a, b) => a + Math.random() * (b - a);
export const reglerKurve = (v) => v ** 1.5; // das Ohr hört nicht linear

export class Klang {
  constructor() {
    this.k = null; this.daten = null; this.puffer = null; this.karteT = 0; this.zuletzt = {}; this.wartet = null;
    this.an = true; this.laut = 0.8; try { this.an = localStorage.getItem('galaxie-ton') !== 'aus'; const l = parseFloat(localStorage.getItem('galaxie-ton-laut')); if (l > 0 && l <= 1) this.laut = l; } catch { /* egal */ }
  }
  merken() { try { localStorage.setItem('galaxie-ton', this.an ? 'an' : 'aus'); localStorage.setItem('galaxie-ton-laut', String(this.laut)); } catch { /* egal */ } }
  schalten(an) { this.an = an; this.merken(); if (an) this.wecken(); }
  lautstaerke(v) { this.an = v > 0; if (v > 0) this.laut = v; this.merken(); if (this.an) this.wecken(); }

  // Holt die Datei schon vorher, damit der Sturz nicht warten muss. Entpackt wird erst, wenn der Ton gebraucht wird.
  holen() { return (this.daten ||= fetch(DATEI).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).catch(() => { this.daten = null; return null; })); }

  // Browser erlauben Ton erst nach einem Tippen: deshalb startet er mit „Fall in“.
  kontext() {
    if (!this.k) { const K = window.AudioContext || window.webkitAudioContext; if (!K) return null; try { this.bauen(new K()); } catch { this.k = null; return null; } }
    if (this.k.state !== 'running') this.k.resume().catch(() => {});
    return this.k;
  }
  wecken() {
    if (!this.an || !this.kontext() || this.puffer || this.laedt) return;
    this.laedt = this.holen().then((d) => d && this.k.decodeAudioData(d.slice(0))).then((p) => { if (!p) return; this.puffer = p; this.daten = null; this.windStarten(); const s = this.wartet; this.wartet = null; if (s) this.sturz(0, this.k.currentTime - s); }).catch(() => {}).finally(() => { this.laedt = null; });
  }
  schlafen() { if (this.k?.state === 'running') this.k.suspend().catch(() => {}); }

  bauen(k) {
    this.k = k;
    // Fängt nur die Spitzen ab, wenn viel zusammenkommt.
    const aus = k.createDynamicsCompressor(); aus.threshold.value = -9; aus.knee.value = 9; aus.ratio.value = 5; aus.attack.value = 0.004; aus.release.value = 0.22; aus.connect(k.destination);
    this.haupt = k.createGain(); this.haupt.gain.value = 0; this.haupt.connect(aus);
  }
  richtung(seite) { if (!this.k.createStereoPanner) return null; const p = this.k.createStereoPanner(); p.pan.value = Math.max(-0.85, Math.min(0.85, seite)); return p; }

  windStarten() {
    const k = this.k; this.windP = this.richtung(0); if (this.windP) this.windP.connect(this.haupt);
    for (const n of ['windTief', 'windHoch']) {
      const [a, d] = STELLE[n], q = k.createBufferSource(), g = k.createGain(); q.buffer = this.puffer; q.loop = true; q.loopStart = a; q.loopEnd = a + d; g.gain.value = 0;
      q.connect(g).connect(this.windP || this.haupt); q.start(0, a + Math.random() * d); this[n] = { q, g };
    }
  }

  // Einmal pro Durchgang: folgt Tempo, Kurven, Boost und Lesen.
  folgen({ tiefe, tempo, boost, lesen, kurve = 0 }) {
    if (!this.k) return; const t = this.k.currentTime, z = (p, w, d = 0.25) => p.setTargetAtTime(w, t, d);
    z(this.haupt.gain, this.an ? glatt(0, 0.25, tiefe) * reglerKurve(this.laut) * 1.3 : 0, this.an ? 0.12 : 0.2);
    if (!this.windTief) return; const m = glatt(30, 1500, tempo), still = 1 - lesen * 0.75;
    z(this.windTief.g.gain, (0.07 + m * 0.4 + boost * 0.18) * still); z(this.windHoch.g.gain, (0.012 + m ** 1.6 * 0.34 + boost * 0.2) * still);
    z(this.windTief.q.playbackRate, 0.86 + m * 0.35); z(this.windHoch.q.playbackRate, 0.8 + m * 0.45 + boost * 0.15);
    if (this.windP) z(this.windP.pan, Math.max(-0.5, Math.min(0.5, kurve * 0.45)), 0.3);
  }

  bereit() { return this.puffer && this.an && this.k.state === 'running'; }

  // Spielt einen Klang ab. fern = 0 nah und klar … 1 weit weg und gedämpft, ab = Anfang überspringen
  spiel(name, { laut = 1, seite = 0, hoehe = 1, fern = 0, spaeter = 0, ab = 0 } = {}) {
    if (!this.bereit()) return false; const k = this.k, [a, d] = STELLE[name], t = k.currentTime + spaeter, q = k.createBufferSource(), g = k.createGain(); if (ab >= d) return false;
    q.buffer = this.puffer; q.playbackRate.value = hoehe; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(laut, t + (ab ? 0.04 : 0.004)); let e = q;
    if (fern > 0.02) { const f = k.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = 15000 * (2200 / 15000) ** fern; e = e.connect(f); }
    e = e.connect(g); const p = seite ? this.richtung(seite) : null; if (p) e = e.connect(p); e.connect(this.haupt); q.start(t, a + ab, d - ab); return true;
  }
  // Einer von mehreren gleichartigen Klängen, nie zweimal derselbe hintereinander
  eins(art, n) { let i = Math.floor(Math.random() * n); if (i === this.zuletzt[art]) i = (i + 1) % n; this.zuletzt[art] = i; return art + i; }

  // Eine Karte öffnet sich: Luft, dickes Papier und ein weiches Aufsetzen, aus der Richtung und Entfernung der Karte.
  // Öffnen sich viele kurz nacheinander, wird jede weitere leiser. So bleibt es voll, aber nie laut.
  karte(seite = 0, nah = 1) {
    if (!this.bereit()) return; const t = this.k.currentTime, seit = t - this.karteT; if (seit < 0.12) return; this.karteT = t;
    this.dicht = (this.dicht || 0) * Math.exp(-seit / 0.7) + 1;
    this.spiel(this.eins('karte', 5), { laut: mische(0.15, 0.44, nah) / this.dicht ** 0.6, seite: seite * 0.75, hoehe: zufall(0.93, 1.07), fern: (1 - nah) * 0.8 });
  }
  boost() { this.spiel('boost', { laut: 0.8, hoehe: zufall(0.96, 1.05) }); }
  trick(name) {
    if (name === 'looping' || name === 'schraube') this.spiel(name, { laut: 0.62, hoehe: zufall(0.95, 1.07), ab: name === 'looping' ? 0.16 : 0 });
    else this.spiel(this.eins('dreh', 2), { laut: 0.66, hoehe: zufall(0.92, 1.08), seite: zufall(-0.25, 0.25) });
  }
  falten() { this.spiel(this.eins('falten', 3), { laut: 0.55, hoehe: zufall(0.95, 1.06) }); }
  // Die Ankunft soll genau dann klingen, wenn der Sturz endet. Kommt die Datei zu spät, steigt der Klang mittendrin ein.
  sturz(rest, ab = 0) {
    if (!this.k || !this.an) return; if (!this.puffer) { this.wartet = this.k.currentTime + Math.max(0, rest - VORLAUF); return; }
    this.spiel('sturz', { laut: 0.7, spaeter: Math.max(0, rest ? rest - VORLAUF : -ab), ab: Math.max(0, ab, rest ? VORLAUF - rest : 0) });
  }
}
