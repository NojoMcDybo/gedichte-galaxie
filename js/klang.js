// Klang ohne Tondateien: Wind, ein ruhiger Akkord je Region und kleine Glocken, alles live erzeugt.
import { glatt, mische } from './welt.js';

// Akkorde in Halbtönen über dem tiefen A (110 Hz)
const AKKORDE = {
  innenschau: [0, 7, 12, 15], liebe: [3, 10, 14, 19], alltag: [5, 12, 16, 21], tiere: [-2, 5, 12, 14], dichten: [0, 7, 14, 16],
  positives: [3, 10, 15, 22], kinder: [5, 9, 16, 19], welt: [-4, 3, 7, 10], musik: [-2, 5, 9, 16], glaube: [-5, 2, 7, 11],
};
const hoehe = (h) => 110 * 2 ** (h / 12);

export class Klang {
  constructor() { this.k = null; this.an = this.gemerkt(); this.glocke0 = 0; }

  gemerkt() { try { return localStorage.getItem('galaxie-ton') !== 'aus'; } catch { return true; } }
  schalten(an) { this.an = an; try { localStorage.setItem('galaxie-ton', an ? 'an' : 'aus'); } catch { /* egal */ } if (an) this.wecken(); }

  // Browser erlauben Ton erst nach einem Tippen: deshalb startet er mit „Fall in“.
  wecken() {
    if (!this.an) return;
    if (!this.k) { const K = window.AudioContext || window.webkitAudioContext; if (!K) return; try { this.bauen(new K()); } catch { this.k = null; return; } }
    if (this.k.state !== 'running') this.k.resume().catch(() => {});
  }
  schlafen() { if (this.k?.state === 'running') this.k.suspend().catch(() => {}); }

  bauen(k) {
    this.k = k;
    const aus = k.createDynamicsCompressor(); aus.connect(k.destination);
    this.haupt = k.createGain(); this.haupt.gain.value = 0; this.haupt.connect(aus);
    // Rauschen als Grundstoff für Wind und Boost
    const n = k.createBuffer(1, k.sampleRate * 3, k.sampleRate), d = n.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { b = b * 0.92 + (Math.random() * 2 - 1) * 0.3; d[i] = b; }
    for (let i = 0; i < 4000; i++) { const t = i / 4000; d[d.length - 4000 + i] = d[d.length - 4000 + i] * (1 - t) + d[i] * t; }
    this.rauschen = n;
    const q = k.createBufferSource(); q.buffer = n; q.loop = true;
    this.windF = k.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 240; this.windF.Q.value = 0.7;
    this.wind = k.createGain(); this.wind.gain.value = 0; q.connect(this.windF).connect(this.wind).connect(this.haupt); q.start();
    // Klangfläche
    this.dach = k.createBiquadFilter(); this.dach.type = 'lowpass'; this.dach.frequency.value = 700;
    const f = k.createGain(); f.gain.value = 0.05; this.dach.connect(f).connect(this.haupt);
    this.stimmen = [0, 1, 2, 3].map((i) => [-4, 4].map((v) => {
      const o = k.createOscillator(); o.type = i ? 'triangle' : 'sine'; o.detune.value = v + i; o.frequency.value = hoehe(AKKORDE.innenschau[i]);
      const g = k.createGain(); g.gain.value = i ? 0.5 / i : 0.8;
      const l = k.createOscillator(), lg = k.createGain(); l.frequency.value = 0.05 + i * 0.023 + (v > 0 ? 0.017 : 0); lg.gain.value = g.gain.value * 0.45; l.connect(lg).connect(g.gain); l.start();
      o.connect(g).connect(this.dach); o.start(); return o;
    }));
    // Nachhall aus zwei Echos
    this.echo = k.createGain(); this.echo.gain.value = 0.5;
    for (const [z, s] of [[0.37, -0.6], [0.53, 0.6]]) {
      const v = k.createDelay(1); v.delayTime.value = z; const r = k.createGain(); r.gain.value = 0.42;
      this.echo.connect(v); v.connect(r).connect(v); this.links(v, s).connect(this.haupt);
    }
  }
  links(quelle, seite) { if (!this.k.createStereoPanner) return quelle; const p = this.k.createStereoPanner(); p.pan.value = Math.max(-0.9, Math.min(0.9, seite)); quelle.connect(p); return p; }

  // Einmal pro Durchgang: folgt Tempo, Boost, Region und Lesen.
  folgen({ tiefe, tempo, boost, region, lesen }) {
    if (!this.k) return; const t = this.k.currentTime, m = glatt(40, 1700, tempo), z = (p, w, d = 0.25) => p.setTargetAtTime(w, t, d);
    z(this.haupt.gain, this.an ? tiefe * 0.75 : 0, 0.3);
    z(this.wind.gain, (0.05 + m * 0.42 + boost * 0.2) * (1 - lesen * 0.8)); z(this.windF.frequency, 190 + m * 850 + boost * 500);
    z(this.dach.frequency, mische(620 + m * 1300, 320, lesen), 0.5);
    if (region && region.key !== this.region) { this.region = region.key; AKKORDE[region.key].forEach((h, i) => this.stimmen[i].forEach((o) => o.frequency.setTargetAtTime(hoehe(h), t, 0.9))); }
  }

  bereit() { return this.k && this.an && this.k.state === 'running'; }

  glocke(seite = 0, laut = 1) {
    if (!this.bereit()) return; const k = this.k, t = k.currentTime; if (t - this.glocke0 < 0.16) return; this.glocke0 = t;
    const a = AKKORDE[this.region || 'innenschau'], h = a[Math.floor(Math.random() * 4)] + (Math.random() < 0.5 ? 24 : 36);
    [[1, 0.05], [2.01, 0.016]].forEach(([v, l]) => {
      const o = k.createOscillator(), g = k.createGain(); o.frequency.value = hoehe(h) * v;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(l * laut, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5 / v);
      const p = this.links(g, seite); o.connect(g); p.connect(this.haupt); p.connect(this.echo); o.start(t); o.stop(t + 1.6);
    });
  }

  // Luftzug: von, nach = Tonhöhe des Rauschens
  zug(von, nach, dauer, laut) {
    if (!this.bereit()) return; const k = this.k, t = k.currentTime, q = k.createBufferSource(), f = k.createBiquadFilter(), g = k.createGain();
    q.buffer = this.rauschen; q.loop = true; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(von, t); f.frequency.exponentialRampToValueAtTime(nach, t + dauer * 0.55); f.frequency.exponentialRampToValueAtTime(Math.max(120, von * 0.8), t + dauer);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(laut, t + dauer * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    q.connect(f).connect(g); g.connect(this.haupt); g.connect(this.echo); q.start(t, Math.random() * 2); q.stop(t + dauer + 0.05);
  }
  boost() {
    this.zug(260, 2400, 1.1, 0.7); if (!this.bereit()) return;
    const k = this.k, t = k.currentTime, o = k.createOscillator(), g = k.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); o.connect(g).connect(this.haupt); o.start(t); o.stop(t + 0.65);
  }
  trick(name) { if (name === 'looping') this.zug(420, 1900, 1.6, 0.4); else if (name === 'schraube') this.zug(500, 3000, 1.5, 0.45); else this.zug(600, 1700, 0.9, 0.35); }
  falten() { [0, 0.16, 0.38, 0.6].forEach((t, i) => setTimeout(() => this.zug(2600 + i * 500, 5200, 0.12, 0.12), t * 1000)); } // Papierrascheln
  sturz(dauer) { this.zug(140, 1500, dauer, 0.6); }
}
