// Musik: „The Spaces Between“ von Scott Buckley. Die Auswertung liegt fertig in partitur.js, deshalb kostet das Mittanzen
// fast keine Rechenzeit, und die Bewegungen wissen schon vorher, wann der nächste Akzent kommt.
import { glatt, mische } from './welt.js';
import { reglerKurve } from './klang.js';
import { LAENGE, EINS, LAUT, TIEF, HELL, HOEHE, AKZENT } from './partitur.js';

const zahlen = (s) => Float32Array.from(s, (c) => parseInt(c, 36) / 35);
const VERLAUF = [LAUT, TIEF, HELL, HOEHE].map(zahlen), STAERKE = zahlen(AKZENT);
// Weiche Kurve durch die Messpunkte (zwei je Sekunde)
function kurve(a, t) {
  const n = a.length, x = t * 2, i = Math.floor(x), f = x - i, p = (k) => a[(((i + k) % n) + n) % n], [A, B, C, D] = [p(-1), p(0), p(1), p(2)];
  return Math.max(0, Math.min(1, B + 0.5 * f * (C - A + f * (2 * A - 5 * B + 4 * C - D + f * (3 * (B - C) + D - A)))));
}

export class Musik {
  // kontext: liefert die Tonanlage der Geräusche. Gebraucht wird sie nur auf iPhones, die die Lautstärke sonst nicht regeln lassen.
  constructor(quelle, kontext) {
    this.quelle = quelle; this.kontext = kontext; this.regler = null;
    this.stellung = 0.8; try { const l = parseFloat(localStorage.getItem('galaxie-musik-laut')); if (l > 0 && l <= 1) this.stellung = l; } catch { /* egal */ }
    this.ton = null; this.an = this.gemerkt(); this.soll = false; this.pegel = 0; this.gesetzt = -1;
    this.uhr = 0; this.zuletzt = -1; this.steht = 1;
    this.k = 0;                                   // wie stark getanzt wird: 0 = ohne Musik, 1 = voll
    this.b = -EINS; this.laut = this.tief = this.hell = 0; this.hoehe = 0.5; this.schlag = 0;
  }
  gemerkt() { try { return localStorage.getItem('galaxie-musik') !== 'aus'; } catch { return true; } }

  // Muss aus einem Tippen heraus kommen, sonst erlaubt der Browser keinen Ton. Geladen wird erst hier.
  start(vonVorn) {
    this.soll = true; if (!this.an) return;
    if (vonVorn && this.ton) { this.ton.pause(); this.ton = null; }
    if (!this.ton) { this.ton = new Audio(this.quelle); this.ton.loop = true; this.pegel = 0; this.gesetzt = 0; this.anschliessen(); }
    this.ton.play().catch(() => {});
  }
  // Die meisten Browser regeln die Lautstärke direkt. iPhones ignorieren das, dort läuft die Musik über die Tonanlage.
  anschliessen() {
    const t = this.ton; this.regler = null; t.volume = 0.5; const geht = Math.abs(t.volume - 0.5) < 0.01; t.volume = geht ? 0 : 1; if (geht) return;
    try { const k = this.kontext?.(); if (!k) return; const g = k.createGain(); g.gain.value = 0; k.createMediaElementSource(t).connect(g).connect(k.destination); this.regler = g; } catch { /* dann bleibt nur die Taste am Gerät */ }
  }
  stellen(v) { if (this.regler) this.regler.gain.setTargetAtTime(v, this.regler.context.currentTime, 0.03); else this.ton.volume = v; }
  lautstaerke(v) { if (v > 0) { if (this.an) this.eilt = 0.6; this.stellung = v; try { localStorage.setItem('galaxie-musik-laut', String(v)); } catch { /* egal */ } } if (v > 0 !== this.an) this.schalten(v > 0); }
  stopp() { this.soll = false; }
  schalten(an) { this.an = an; try { localStorage.setItem('galaxie-musik', an ? 'an' : 'aus'); } catch { /* egal */ } if (an && this.soll) this.start(); }
  schlafen() { this.ton?.pause(); }
  weiter() { if (this.soll && this.an) this.start(); }

  // Akzent zum Zeitpunkt „spaeter“ Schläge zuvor: steigt kurz vor dem Schlag an und klingt weich aus.
  akzent(spaeter = 0) {
    const x = this.b - spaeter, i = Math.floor(x); let a = 0;
    for (let j = i - 1; j <= i + 1; j++) { if (j < 0) continue; const d = x - j; a = Math.max(a, STAERKE[j % LAENGE] * glatt(-0.22, 0.06, d) * (1 - glatt(0.06, 1.9, d))); }
    return a;
  }

  schritt(dt, ruhig, lesen) {
    const t = this.ton, spielt = this.an && this.soll;
    // Lautstärke weich nachführen; ist sie unten, wird angehalten. 
    this.pegel += ((spielt ? reglerKurve(this.stellung) * mische(1, 0.82, lesen) : 0) - this.pegel) * (1 - Math.exp(-dt * (spielt ? (this.eilt > 0 ? 9 : 1.4) : 3))); this.eilt = Math.max(0, (this.eilt || 0) - dt);
    if (t) {
      const v = this.pegel < 0.002 ? 0 : Math.min(1, this.pegel); if (Math.abs(v - this.gesetzt) > 0.002 || (!v && this.gesetzt)) { this.stellen(v); this.gesetzt = v; }
      if (!spielt && !v && !t.paused) t.pause();
    }
    // Eigene Uhr, die gleichmäßig läuft und der Musik nur sanft nachgezogen wird: So ruckt nichts.
    const ist = t && !t.paused ? t.currentTime : -1; this.steht = ist >= 0 && ist !== this.zuletzt ? 0 : this.steht + dt; this.zuletzt = ist;
    const hoerbar = spielt && ist >= 0 && this.steht < 0.4; let passt = false; this.uhr += dt;
    if (hoerbar) {
      let d = (ist - this.uhr) % LAENGE; if (d > LAENGE / 2) d -= LAENGE; if (d < -LAENGE / 2) d += LAENGE;
      if (Math.abs(d) < 0.3) { this.uhr += Math.max(-0.12 * dt, Math.min(0.12 * dt, d * dt * 1.5)); passt = true; } else if (this.k < 0.03) { this.uhr = ist; passt = true; }
    }
    this.uhr = ((this.uhr % LAENGE) + LAENGE) % LAENGE; this.b = this.uhr - EINS;
    const [l, tf, hl, ho] = VERLAUF.map((a) => kurve(a, this.uhr)); this.laut = l; this.tief = tf; this.hell = hl; this.hoehe += (ho - this.hoehe) * (1 - Math.exp(-dt * 1.3)); this.schlag = this.akzent();
    this.k += ((passt && !ruhig ? glatt(0.01, 0.16, this.laut) : 0) - this.k) * (1 - Math.exp(-dt * 1.8)); if (this.k < 0.002) this.k = 0;
  }
}
