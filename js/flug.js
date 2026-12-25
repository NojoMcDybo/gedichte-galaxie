// Kamera, Schwerelosigkeit, Autopilot und der Fall von der Karte in den Raum.
import { glatt, mische, WEITE, gedichte } from './welt.js';
import { Papier, ART, HAUSTIERE, RADIUS } from './papier.js';
import { Tanz } from './tanz.js';

const FLACH = (12 * Math.PI) / 180; // fast ohne Perspektive: wirkt wie eine Karte
const winkel = (d) => Math.atan2(Math.sin(d), Math.cos(d));

function mal(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}

// Achsen aus Gieren, Nicken, Rollen und zurück. Gedreht wird um die eigenen Achsen, damit Loopings kein Ende kennen.
function achsen(g, n, w) {
  const cg = Math.cos(g), sg = Math.sin(g), cn = Math.cos(n), sn = Math.sin(n), c = Math.cos(w), s = Math.sin(w), r = [cg, 0, -sg], u = [sg * sn, cn, cg * sn];
  return { f: [-sg * cn, sn, -cg * cn], r: r.map((v, i) => v * c - u[i] * s), u: u.map((v, i) => v * c + r[i] * s) };
}
function drehe(a, gier, nick, roll = 0) {
  const misch = (x, y, w) => { const c = Math.cos(w), s = Math.sin(w); for (let i = 0; i < 3; i++) { const p = x[i], q = y[i]; x[i] = p * c - q * s; y[i] = q * c + p * s; } };
  misch(a.f, a.r, gier); misch(a.u, a.f, nick); misch(a.r, a.u, roll); return a;
}
function winkelAus({ f, r }) {
  const n = Math.asin(Math.max(-1, Math.min(1, f[1]))), g = Math.atan2(-f[0], -f[2]), cg = Math.cos(g), sg = Math.sin(g), cn = Math.cos(n), sn = Math.sin(n);
  return [g, n, Math.atan2(-(r[0] * sg * sn + r[1] * cn + r[2] * cg * sn), r[0] * cg - r[2] * sg)];
}

// Drehungen als Quaternion: zum weichen Überblenden zweier Haltungen
function alsQ(X, Y, Z) {
  const t = X[0] + Y[1] + Z[2]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; }
  else if (X[0] > Y[1] && X[0] > Z[2]) { const s = Math.sqrt(1 + X[0] - Y[1] - Z[2]) * 2; q = [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; }
  else if (Y[1] > Z[2]) { const s = Math.sqrt(1 + Y[1] - X[0] - Z[2]) * 2; q = [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; }
  else { const s = Math.sqrt(1 + Z[2] - X[0] - Y[1]) * 2; q = [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]; }
  return q;
}
const malQ = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const gegenQ = (q) => [-q[0], -q[1], -q[2], q[3]];
const alsDrehung = (q) => { const s = q[3] < 0 ? -1 : 1, n = Math.hypot(q[0], q[1], q[2]), k = n < 1e-7 ? 2 * s : (2 * Math.atan2(n, q[3] * s) * s) / n; return [q[0] * k, q[1] * k, q[2] * k]; }; // Achse mal Winkel
const ausDrehung = (v) => { const w = Math.hypot(...v), k = w < 1e-7 ? 0.5 : Math.sin(w / 2) / w; return [v[0] * k, v[1] * k, v[2] * k, Math.cos(w / 2)]; };
const achsenQ = ([x, y, z, w]) => [[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]];

// Alle Bewegungen laufen durch diese straffe, gut gedämpfte Feder. Sie kennt das Tempo des Ziels und hinkt deshalb kaum nach,
// macht aber aus jedem Knick und Sprung zwischen zwei Bewegungen einen weichen Übergang.
const STRAFF = 17;
class Weich {
  constructor() { this.neu(); }
  neu() { this.L = null; this.gehalten = false; }
  schritt(dt, L, X, Y, Z) {
    const roh = alsQ(X, Y, Z);
    if (!this.L) { Object.assign(this, { L: [...L], q: roh, v: [0, 0, 0], w: [0, 0, 0], rL: L, rq: roh, rv: null, rw: null }); return [L, X, Y, Z]; }
    if (dt <= 0) return [[...this.L], ...achsenQ(this.q)];
    let rv = L.map((x, i) => (x - this.rL[i]) / dt), rw = alsDrehung(malQ(roh, gegenQ(this.rq))).map((x) => x / dt);
    if (!this.rv) { this.v = [...rv]; this.w = [...rw]; this.rv = rv; this.rw = rw; }
    // Ein echter Sprung ist kein Tempo: für diesen einen Durchgang gilt das alte weiter.
    const sprung = !this.gehalten && (Math.hypot(...rv.map((x, i) => x - this.rv[i])) > 60 || Math.hypot(...rw.map((x, i) => x - this.rw[i])) > 9);
    if (sprung) { rv = this.rv; rw = this.rw; } this.gehalten = sprung;
    const n = Math.ceil(dt / 0.009), h = dt / n;
    for (let k = 1; k <= n; k++) {
      const vor = (k / n - 1) * dt, zq = malQ(ausDrehung(rw.map((x) => x * vor)), roh), e = alsDrehung(malQ(zq, gegenQ(this.q)));
      for (let i = 0; i < 3; i++) {
        this.v[i] += (STRAFF * STRAFF * (L[i] + rv[i] * vor - this.L[i]) + 2 * STRAFF * (rv[i] - this.v[i])) * h; this.L[i] += this.v[i] * h;
        this.w[i] += (STRAFF * STRAFF * e[i] + 2 * STRAFF * (rw[i] - this.w[i])) * h;
      }
      const q = malQ(ausDrehung(this.w.map((x) => x * h)), this.q), l = Math.hypot(...q); this.q = q.map((x) => x / l);
    }
    this.rL = L; this.rq = roh; this.rv = rv; this.rw = rw;
    return [[...this.L], ...achsenQ(this.q)];
  }
}

export class Kamera {
  constructor() { this.e = [0, 0, 0]; this.gier = this.nick = this.roll = 0; this.fov = FLACH; this.B = this.H = 1; this.s2 = 0.05; }

  rechnen() {
    const { gier: g, nick: n, roll: w } = this, cg = Math.cos(g), sg = Math.sin(g), cn = Math.cos(n), sn = Math.sin(n), c = Math.cos(w), s = Math.sin(w);
    this.f = [-sg * cn, sn, -cg * cn];
    const r = [cg, 0, -sg], u = [sg * sn, cn, cg * sn];
    this.r = r.map((v, i) => v * c - u[i] * s); this.u = u.map((v, i) => v * c + r[i] * s);
    const t = Math.tan(this.fov / 2); this.skala = this.H / 2 / t;
    const st = Math.tan(Math.max(this.fov, 0.9) / 2); // Sterne bleiben auch auf der Karte ein weiter Himmel
    const { r: R, u: U, f: F, e: E } = this, dot = (a) => a[0] * E[0] + a[1] * E[1] + a[2] * E[2];
    const V = [R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, -dot(R), -dot(U), dot(F), 1];
    const P = (t, nah, fern) => [this.H / this.B / t, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, (fern + nah) / (nah - fern), -1, 0, 0, (2 * fern * nah) / (nah - fern), 0];
    const p = P(t, 2, 4e5);
    this.m = mal(p, V);
    const S = V.slice(); S[12] = S[13] = S[14] = 0;
    this.ms = mal(P(st, 0.1, 10), S);
    this.mp = new Float32Array(p);
    return this;
  }

  flach(cx, cy, s) {
    this.fov = FLACH; this.gier = this.nick = this.roll = 0; this.s2 = s;
    this.e = [cx, cy, this.H / 2 / (s * Math.tan(FLACH / 2))];
    return this.rechnen();
  }

  strahl(x, y) { const a = (x - this.B / 2) / this.skala, b = (this.H / 2 - y) / this.skala; return this.f.map((v, i) => v + this.r[i] * a + this.u[i] * b); }
  get weit() { return this.B < this.H ? 1.22 : 1.06; }
}

// Weg zwischen Karte und Raum. Der Bildausschnitt wächst gleichmäßig, während sich die Tiefe entfaltet.
export class Fall {
  constructor(karte, ende, hoch, dauer) {
    Object.assign(this, { karte: { ...karte }, ende, hoch, dauer, t: 0 });
    this.sprung = hoch ? 0 : 1.5 * glatt(0.12, 0.5, karte.s); // aus der Nähe erst Schwung holen, dann stürzen
  }

  schritt(dt, k) {
    this.t = Math.min(1, this.t + dt / this.dauer);
    const t = this.hoch ? 1 - glatt(0, 1, this.t) * 0.35 - this.t * 0.65 : this.t, x = Math.pow(t, this.hoch ? 1.2 : 0.92), e = x * x * x * (x * (6 * x - 15) + 10);
    const u = glatt(0.12, 0.8, t), E = this.ende, D = 1000;
    k.fov = mische(FLACH, k.weit, glatt(0.1, 0.92, t));
    const s0 = this.karte.s, s1 = k.H / 2 / (D * Math.tan(k.weit / 2));
    const s = Math.exp(mische(Math.log(s0), Math.log(s1), e) - this.sprung * Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 2);
    const w = Math.abs(s1 / s0 - 1) < 0.2 || this.sprung ? e : (1 / s - 1 / s0) / (1 / s1 - 1 / s0), K = mische(1, WEITE, u);
    k.e = [mische(this.karte.x * K, E.p[0], w), mische(this.karte.y * K, E.p[1], w), mische(0, E.p[2] - D, e) + k.H / 2 / (s * Math.tan(k.fov / 2))];
    const dreh = glatt(0.45, 1, t);
    k.gier = winkel(E.gier) * dreh; k.nick = E.nick * dreh;
    k.roll = this.hoch ? (E.roll || 0) * dreh : -0.5 * Math.sin(Math.PI * glatt(0.12, 1, t)) ** 2;
    k.s2 = s;
    k.rechnen();
    return u;
  }
}

// Kunstflug: Sekunden je Durchgang. Verketten geht ohne Absetzen: gleiche Tricks laufen ineinander, andere stehen an.
const TRICKS = { looping: 1.75, rolle: 0.95, schraube: 1.6, kreisel: 1.1, kobra: 2, acht: 3.4, blatt: 3.6, runde: 4.8 };
const KETTE = new Set(['looping', 'rolle', 'kreisel']);
const REIHE = { flieger: ['looping', 'rolle', 'kobra', 'schraube', 'acht', 'blatt'], papier: ['kreisel', 'looping', 'blatt', 'acht', 'rolle'] };
export const G = 0.36; // Größe des Papiers vor der Kamera
const zufall = (w) => (Math.random() - 0.5) * w;
const RASTER = (name) => (TRICKS[name] < 1.2 ? 1 : TRICKS[name] < 3 ? 2 : 4); // Schläge, auf denen ein Trick ankommen darf
const RAMPE = 0.34375, rampenZeit = (u) => (u < RAMPE ? Math.log((0.45 + 1.6 * u) / 0.45) / 1.6 : Math.log(1 / 0.45) / 1.6 + u - RAMPE);

export class Flug {
  constructor() {
    this.musik = null; this.tanz = new Tanz(); this.weich = new Weich(); this.takt = 0; this.platz = 1;
    this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.gier = this.nick = this.roll = this.wg = this.wn = 0; this.auto = null; this.da = 0;
    this.lage = [0, -11, -48]; this.lageV = [0, 0, 0]; this.schub = 0; this.spuren = [[], []]; this.spurT = 0; this.boost = this.boostRest = 0; this.kunst = null; this.bis = 5;
    this.blick = [0, 0]; this.blickV = [0, 0]; this.zeige = [0, 0];                // wohin man schaut, wohin der Cursor den Flieger zieht
    this.papier = new Papier(); this.ruheT = this.steht = 0;
    this.figur = this.soll = 'flieger'; this.fertig = 1;       // aktuelle Figur, gewünschte Figur, wie weit gefaltet (0 = flaches Blatt)
    this.lot = 0; this.schleife = 0; this.bogen = 0;          // Schräglage zum Horizont, von Hand geflogene Loopings
    this.heim = 'kranich'; this.wahl = null; this.gastT = 0; this.reihe = []; this.folge = 0; this.kette = 0; this.sx = this.sy = this.sr = 0;
    this.neig = [0, 0, 0]; this.neigV = [0, 0, 0]; this.boe = 2; // Nicken, Gieren, Rollen schwingen nach
    this.hinten = false;
  }

  tempo() { return Math.hypot(...this.v); }

  start(p) {
    this.p = [...p]; this.v = [0, 0, -70]; this.gier = this.nick = this.roll = this.wg = this.wn = 0; this.auto = null; this.spuren = [[], []];
    this.weich.neu(); this.da = this.ruheT = 0; this.figur = this.soll = 'flieger'; this.fertig = 1; this.reihe = []; this.kette = 0; this.lot = this.schleife = this.bogen = this.gastT = 0; this.wahl = null; this.schub = 0.35; this.bis = 9; this.kunst = null; this.lage = [0, -11, 40]; this.lageV = [0, 0, 0]; this.blick = [0, 0]; this.blickV = [0, 0]; this.neig = [0, 0, 0]; this.neigV = [0, 0, 0];
  }

  get lebendig() { return this.figur !== 'flieger'; }

  // Ohne Namen: der nächste aus der Reihe, vor einer Karte die Runde darum.
  trick(name, seite, selbst) {
    if (this.da < 1) return false;
    if (!name) { const r = REIHE[this.lebendig ? 'papier' : 'flieger']; name = this.auto?.steht && this.folge % 3 !== 1 ? 'runde' : r[this.folge % r.length]; this.folge++; }
    const k = this.kunst;
    if (k) {
      if (selbst) return false;
      if (k.name === name && KETTE.has(name) && !this.reihe.length) { k.n++; k.ziel = null; this.kette++; return true; }
      if (this.reihe.length < 40) this.reihe.push([name, seite]); return true;
    }
    let g = null; if (name === 'runde') { g = this.karteVor?.(); if (!g) return false; }
    this.kunst = { name, seite: seite ?? (Math.random() < 0.5 ? -1 : 1), g, t: 0, n: 1, tempo: 1, ziel: null, rampe: 0.45 }; this.kette++; this.beiTrick?.(name); return true;
  }
  // Zur Musik kommen Tricks genau auf einem Schlag an: etwas schneller oder langsamer, aber ohne Ruck.
  imTakt(dt, rest) {
    const k = this.kunst, m = this.musik; if (!m?.k) return 1;
    if (k.ziel === null) { const r = RASTER(k.name); k.ziel = Math.round((m.b + rest) / r) * r; while (k.ziel - m.b < rest * 0.74) k.ziel += r; }
    if (rest > 0.15) k.tempo += (Math.max(0.6, Math.min(1.4, rest / Math.max(0.05, k.ziel - m.b))) - k.tempo) * (1 - Math.exp(-dt * 7));
    return mische(1, k.tempo, Math.min(1, m.k * 3));
  }

  // Weiter in der Kette, sonst ist die Vorstellung vorbei.
  trickEnde() { this.kunst = null; const r = this.reihe.shift(); if (!r || !this.trick(...r)) { this.beiKette?.(this.kette); this.kette = 0; } }

  // Neu falten: die nächste Figur, auf Wunsch eine bestimmte. Nach der letzten kommt wieder der Flieger.
  falten(name) {
    if (this.da < 1) return; const alle = ['flieger', this.heim, ...HAUSTIERE.filter((n) => n !== this.heim)], i = alle.indexOf(this.soll);
    this.wahl = name || alle[(i + 1) % alle.length]; this.gastT = 0; this.beiFalten?.();
  }
  // Mit der Maus angestupst
  stups(x, y) { this.lageV[0] += x * 0.5; this.lageV[1] -= y * 0.5; this.neigV[2] -= x * 0.09; this.neigV[1] -= x * 0.05; this.neigV[0] -= y * 0.05; }

  schub1(dauer = 1.1) { if (this.boostRest <= 0 && this.boost < 0.3) this.beiBoost?.(); this.boostRest = Math.max(this.boostRest, dauer); }

  // Der Flieger hat ab und zu von selbst Lust auf ein Kunststück.
  laune(dt) {
    if (this.kunst || this.da < 1) return;
    this.bis -= dt; if (this.bis > 0) return;
    // Zur Musik geht es erst los, wenn der Trick mit der nächsten Eins endet.
    const m = this.musik, eins = m?.k > 0.3; if (eins) { const q = ((m.b % 4) + 4) % 4; if (q < 1.9 || q > 2.1) return; if (this.tanz.voll) { this.bis = 2; return; } }
    if (this.ruheT > 1) { this.bis = 12 + Math.random() * 14; this.trick(Math.random() < 0.6 ? 'runde' : 'kreisel', undefined, true); return; }
    if (this.auto ? this.auto.steht || this.auto.t > 0.4 || this.auto.dauer < 3 : this.tempo() < 130) return;
    this.bis = 6 + Math.random() * 8;
    const schnell = this.tempo() > 240, w = Math.random();
    this.trick(this.lebendig ? (w < 0.6 ? 'rolle' : 'looping') : schnell ? (w < 0.35 ? 'looping' : w < 0.65 ? 'rolle' : w < 0.85 ? 'schraube' : 'kobra') : w < 0.4 ? 'rolle' : w < 0.7 ? 'blatt' : 'acht', this.wg > 0.15 ? -1 : this.wg < -0.15 ? 1 : undefined, true);
  }

  // Gleitet vor ein Gedicht und parkt so, dass es den freien Teil des Bildes füllt.
  zuGedicht(g, k) {
    const n = this.p.map((v, i) => v - g.P[i]); n[1] *= 0.45;
    const q = Math.hypot(...n) || 1, a = { g, n: n.map((v) => v / q), roll: 0, roll0: 0 };
    this.rahmen(a, k); this.gleiten(a);
  }

  // Abstand und Schiebeweg; auch nach dem Drehen des Handys neu zu rechnen.
  rahmen(a, k) {
    const { w, h } = a.g.s, oben = 70, unten = k.B < 720 && k.H > 520 ? 108 : 20, frei = k.H - oben - unten;
    const breit = (k.B * (k.B < 720 ? 0.93 : 0.8)) / w; // Bildpunkte je Karteneinheit; Fließtext hat 15 Einheiten
    const s = Math.min(breit, 1.5, Math.max(frei / h, 0.95));
    a.abst = (k.H / 2 / Math.tan(k.weit / 2)) * 1.25 / s; a.jePunkt = 1.25 / s;
    a.ueber = Math.max(0, h * s - frei); a.mitte = (unten - oben) / 2; a.roll = Math.min(a.roll, a.ueber);
  }

  wenden(g, n) { [this.gier, this.nick, this.lot] = winkelAus(drehe(achsen(this.gier, this.nick, this.lot), g, n)); }

  schieben(px) { const a = this.auto; if (!a?.g || !a.ueber) return false; a.roll = Math.max(0, Math.min(a.ueber, a.roll + px)); return true; }
  // Punkt auf der Karte, auf den die Kamera schaut
  blickPunkt(a) { const o = -(a.mitte + a.roll0 - a.ueber / 2) * a.jePunkt; return a.g.P.map((v, i) => v + a.g.ry[i] * o); }

  zuRegion(r) {
    const n = this.p.map((v, i) => v - [r.X, r.Y, r.Z][i]), q = Math.hypot(...n) || 1;
    const ein = einstieg(r, n.map((v) => v / q));
    this.gleiten({ punkt: ein, blick: [r.X, r.Y, r.Z] });
  }

  gleiten(a) {
    const nach = this.zielPunkt(a), weg = Math.hypot(...nach.map((v, i) => v - this.p[i]));
    a.t = 0; a.dauer = this.gemach ? Math.min(10, Math.max(3.4, 2.4 + weg / 800)) : Math.min(6, Math.max(1.5, 1.2 + weg / 1500)); a.von = [...this.p];
    const m = this.tempo(), g = Math.min(1, (weg * 0.8) / (m * a.dauer || 1)); a.v0 = this.v.map((v) => v * g * a.dauer);
    if (this.musik?.k > 0.3) { const b = this.musik.b; let z = Math.round((b + a.dauer) / 2) * 2; while (z - b < Math.max(1.5, a.dauer * 0.8)) z += 2; const f = (z - b) / a.dauer; a.dauer = z - b; a.v0 = a.v0.map((v) => v * f); } // Ankunft auf dem Schlag
    this.auto = a;
  }

  zielPunkt(a) { return a.g ? this.blickPunkt(a).map((v, i) => v + a.n[i] * a.abst) : a.punkt; }

  abbrechen() { this.auto = null; }

  schritt(dt, ein, k, zeit, ruhig) {
    const { p, v } = this; let fov = k.weit;
    this.boostRest = Math.max(0, this.boostRest - dt);
    const bz = !this.auto && (ein.boost || this.boostRest > 0) ? 1 : 0; this.boost += (bz - this.boost) * (1 - Math.exp(-dt * (bz ? 5 : 1.5)));
    if (!ruhig) this.laune(dt);
    if (this.auto) {
      const a = this.auto; a.t = Math.min(1, a.t + dt / a.dauer);
      if (a.g) a.roll0 += (a.roll - a.roll0) * (1 - Math.exp(-dt * 14));
      const x = a.t, t = x * x * x * (x * (6 * x - 15) + 10), nach = this.zielPunkt(a), alt = [...p];
      const los = x * (1 - x) ** 3; // vorhandener Schwung läuft weich aus
      for (let i = 0; i < 3; i++) p[i] = mische(a.von[i], nach[i], t) + a.v0[i] * los;
      for (let i = 0; i < 3; i++) v[i] = dt > 0 ? (p[i] - alt[i]) / dt : 0;
      const b = a.g ? this.blickPunkt(a) : a.blick, d = b.map((w, i) => w - p[i]), L = Math.hypot(...d) || 1, f = 1 - Math.exp(-dt * mische(1, 6.5, glatt(0, 0.8, x)));
      const dg = winkel(Math.atan2(-d[0], -d[2]) - this.gier) * f, dn = (Math.asin(d[1] / L) - this.nick) * f;
      this.lot *= 1 - f; this.schleife = this.bogen = 0; this.gier += dg; this.nick += dn; this.wg = dt > 0 ? dg / dt : 0; this.wn = dt > 0 ? dn / dt : 0;
      this.schub = mische(this.schub, Math.min(1, this.tempo() / 900), 1 - Math.exp(-dt * 3));
      if (a.t >= 1 && !a.steht) { a.steht = true; this.v = [0, 0, 0]; this.schub = 0; this.bis = 4 + Math.random() * 5; if (!a.g) this.auto = null; }
    } else {
      // Drehen und Schieben haben beide Trägheit: loslassen heißt weitertreiben.
      // Voll nach oben gezogen geht es enger herum, das trägt durch den ganzen Looping.
      const zg = -ein.x * 1.15, zn = ein.y * (0.95 + 0.85 * Math.abs(ein.y) ** 3), kd = 1 - Math.exp(-dt * 2.6);
      this.wg += (zg - this.wg) * kd; this.wn += (zn - this.wn) * kd;
      const steigt = this.schub > 0.15 || ein.schub > 0; if (!steigt && Math.abs(this.nick) > 1.2 && this.nick * this.wn > 0) this.wn = 0; // im Stand kippt der Blick nicht über
      [this.gier, this.nick, this.lot] = winkelAus(drehe(achsen(this.gier, this.nick, this.lot), this.wg * dt, this.wn * dt));
      // Wer nicht mehr zieht, rollt sich wieder gerade.
      const zieht = Math.abs(ein.y) > 0.3 && steigt && (Math.abs(this.lot) > 1 || Math.abs(this.nick) > 0.9);
      if (!zieht) { const m = Math.abs(this.lot), weg = Math.min(m, (m * 1.5 + Math.min(1, m * 3) * 0.9) * Math.cos(this.nick) * dt); this.lot -= Math.sign(this.lot) * weg; }
      // Mitzählen, wenn jemand ganz herum geflogen ist
      if (Math.abs(this.wn) < 0.2 || this.bogen * this.wn < 0) { this.bogen = 0; if (Math.abs(this.wn) < 0.05) this.schleife = 0; }
      if (steigt) this.bogen += this.wn * dt; if (Math.abs(this.bogen) > 2 * Math.PI) { this.bogen -= Math.sign(this.bogen) * 2 * Math.PI; this.schleife++; this.beiTrick?.('looping'); }
      this.schub += (Math.max(ein.schub, bz) - this.schub) * (1 - Math.exp(-dt * 2.2));
      const f = ein.richt || k.f, soll = 620 * (1 + this.boost * 1.3) * this.schub, m = this.tempo();
      const zug = Math.abs(this.schub) > 0.03 ? (0.95 + this.boost * 1.1) * Math.abs(this.schub) : 0;
      for (let i = 0; i < 3; i++) {
        v[i] += (f[i] * soll - v[i]) * (1 - Math.exp(-dt * zug)) + f[i] * ein.stoss;
        // Ohne Schub kommt man von selbst fast zum Stehen, ein Hauch Drift bleibt.
        v[i] *= Math.exp(-dt * (m < 7 ? 0.02 : mische(0.85, 0.26, Math.min(1, Math.abs(this.schub) * 2.5))));
        p[i] += v[i] * dt;
      }
      ein.stoss = 0;
      const d = Math.hypot(p[0] / 10800, p[1] / 10800, p[2] / 9000); // Rand des Systems zieht sanft zurück
      if (d > 1) for (let i = 0; i < 3; i++) v[i] -= p[i] * (d - 1) * dt * 0.5;
    }
    const bf = 1 - Math.exp(-dt * 8.5), bm = this.auto ? 0.05 : 1; // vor einem Gedicht bleibt der Blick fast ruhig
    for (let i = 0; i < 2; i++) { this.blickV[i] += (ein.blick[i] * bm - this.blickV[i]) * bf; this.blick[i] += (this.blickV[i] - this.blick[i]) * bf; } // zweistufig: läuft weich an und aus
    const zr = ruhig ? 0 : Math.max(-0.42, Math.min(0.42, -this.wg * 0.3));
    this.roll += (zr - this.roll) * (1 - Math.exp(-dt * 2));
    const tempo = this.tempo(), still = this.auto?.steht ? 0.12 : 1;
    if (!ruhig) fov += 0.2 * glatt(500, 3200, tempo) + 0.2 * this.boost;
    k.fov += (fov - k.fov) * (1 - Math.exp(-dt * 3));
    // Leises Schweben
    const s = ruhig ? 0 : still;
    const mk = this.musik?.k || 0, mb = ((this.musik?.b || 0) * Math.PI) / 4; // mit Musik wiegt sich auch der Blick in Zwei-Takt-Bögen
    k.e = [p[0], p[1] + mische(Math.sin(zeit * 0.55), Math.sin(mb), mk) * 7 * s, p[2]];
    let kg = this.blick[0] + mische(Math.sin(zeit * 0.31), Math.cos(mb), mk) * 0.008 * s, kn = this.blick[1] + mische(Math.sin(zeit * 0.43 + 1), Math.sin(mb * 2), mk) * 0.007 * s, kr = this.roll + mische(Math.sin(zeit * 0.27), Math.sin(mb), mk) * 0.022 * s;
    // Die Kamera macht Kunststücke nur angedeutet mit, sonst wird einem schwindelig.
    if (!ruhig) {
      const t = this.kunst, w = t ? glatt(0, 0.5, t.t) * glatt(0, 0.5, t.n - t.t) : 0;
      if (t?.name === 'looping') kn += w * 0.13; else if (t?.name === 'rolle' || t?.name === 'schraube') kr += w * 0.2 * t.seite;
      const z = this.boost * 0.0022; kn += Math.sin(zeit * 71) * z; kg += Math.sin(zeit * 57) * z; kr += Math.sin(zeit * 43) * z;
    }
    [k.gier, k.nick, k.roll] = winkelAus(drehe(achsen(this.gier, this.nick, this.lot), kg, kn, kr));
    k.rechnen();
  }

  // Versatz und Drehung des laufenden Kunststücks: x, y, z, Nase hoch, Rolle, Gieren
  kunststueck(dt, hochkant) {
    const k = this.kunst; if (!k || k.name === 'runde') return [0, 0, 0, 0, 0, 0];
    const rampe = Math.min(1, 0.45 + 1.6 * k.t, 0.45 + 1.6 * Math.max(0, k.n - k.t)); // sanft hinein und heraus, dazwischen volles Tempo
    const jeSchlag = TRICKS[k.name] / 1.18, rest = (k.t < RAMPE ? rampenZeit(RAMPE) - rampenZeit(k.t) + rampenZeit(k.n - RAMPE) : rampenZeit(Math.max(0, k.n - k.t))) * jeSchlag;
    k.rampe += (rampe - k.rampe) * (1 - Math.exp(-dt * 14)); // auch beim Verketten kein Ruck
    k.t += (dt / jeSchlag) * k.rampe * this.imTakt(dt, rest); const ende = k.t >= k.n; if (ende) k.t = k.n;
    const t = k.t, s = k.seite, w = t * 2 * Math.PI, e = glatt(0, 0.16, t) * glatt(1, 0.84, t); if (ende) this.trickEnde();
    switch (k.name) {
      case 'looping': { const r = hochkant ? 11.5 : 10; return [0, r * (1 - Math.cos(w)), -r * Math.sin(w), w, 0, 0]; }
      case 'rolle': return [s * 6.5 * Math.sin(w), 3.4 * (1 - Math.cos(w)), -4 * Math.abs(Math.sin(w / 2)), 0, s * w, 0]; // rollt in die Richtung, in die er ausweicht
      case 'kreisel': return [0, 2.4 * (1 - Math.cos(w)), 0, 0.12 * Math.sin(w), 0.22 * Math.sin(w), s * w];
      // Kobra: Nase hoch, fast stehen bleiben, dann nach vorn wegkippen
      case 'kobra': { const h = glatt(0, 0.35, t) * glatt(0.85, 0.5, t), v = Math.sin(Math.PI * glatt(0.55, 1, t)); return [0, 7 * h, 13 * h - 9 * v, 1.75 * h - 0.45 * v, 0.1 * Math.sin(w * 4) * h, 0]; }
      case 'acht': return [s * (hochkant ? 9 : 17) * Math.sin(w) * e, 6 * Math.sin(w * 2) * e + 3 * e, -5 * (1 - Math.cos(w * 2)) * 0.5, 0.35 * Math.cos(w * 2) * e, s * 0.85 * Math.cos(w) * e, -s * 0.7 * Math.cos(w) * e];
      // Blatt: fällt schaukelnd wie Laub und fängt sich wieder
      case 'blatt': { const f = glatt(0, 0.62, t) * glatt(1, 0.72, t), q = Math.sin(t * 19); return [s * 6 * q * e, 9 * glatt(0, 0.15, t) * glatt(0.7, 0.2, t) - 9 * f + 1.6 * Math.abs(q) * e, 0, 0.3 * Math.cos(t * 19) * e, s * 0.85 * q * e, 0]; }
      default: { const m = Math.sin(w / 2); return [s * 3.6 * Math.sin(w * 2) * m, 3.6 * (1 - Math.cos(w * 2)) * m, -20 * m, 0, -s * w * 3, 0]; }
    }
  }

  // Bahn um eine Karte: rechts los, hinten vorbei, vorn unter dem Text wieder herum. Gerechnet vor der Kamera.
  runde(dt, k, ort) {
    const t = this.kunst; t.t = Math.min(1, t.t + (dt / TRICKS.runde) * this.imTakt(dt, (1 - t.t) * TRICKS.runde));
    const d = [t.g.X, t.g.Y, t.g.Z].map((v, i) => (t.g.P?.[i] ?? v) - k.e[i]), dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], fern = dot(k.f), tief = Math.max(90, fern);
    // Wer mittendrin losfliegt, holt ihn in weichem Bogen zurück.
    if (t.ab || fern < 90 || this.schub > 0.3 || (this.auto && !this.auto.steht)) { t.ab = (t.ab || 0) + dt / 0.7; if (t.ab >= 1) { this.trickEnde(); return null; } }
    const s = 48 / tief, cx = dot(k.r) * s, cy = dot(k.u) * s, hw = t.g.s.w * 0.625 * s, hh = t.g.s.h * 0.625 * s;
    const H = 48 * Math.tan(k.fov / 2), B = (H * k.B) / k.H, A = Math.min(hw + 6, Math.max(6, B + 2 - Math.abs(cx)));
    const unten = Math.max(cy - hh - 3, -H + 4.5), oben = Math.max(unten + 4, Math.min(cy + hh * 0.7, H - 7)), my = (unten + oben) / 2, ry = (oben - unten) / 2;
    const punkt = (w) => { const z = -48 - Math.sin(w) * (w < Math.PI ? 17 : 13), q = -z / 48; return [(cx + A * Math.cos(w)) * q, (my + ry * Math.sin(w)) * q, z]; };
    const w = mische(t.t, glatt(0, 1, t.t), 0.35) * 2 * Math.PI, a = punkt(w), b = punkt(w + 0.02), v = b.map((x, i) => x - a[i]);
    const e = glatt(0, 0.14, t.t) * glatt(1, 0.86, t.t) * (1 - glatt(0, 1, t.ab || 0));
    if (t.t >= 1) this.trickEnde();
    return { ort: ort.map((x, i) => mische(x, a[i], e)), e, um: w > Math.PI ? 2 * Math.PI : 0, gier: w + winkel(Math.atan2(-v[0], -v[2]) - w), nick: Math.atan2(v[1], Math.hypot(v[0], v[2])), hinten: w < Math.PI };
  }

  // Der Papierflieger hängt federnd vor der Kamera. fall: 0 bis 1 während des Sturzes, sonst null
  flieger(dt, k, zeit, ruhig, lesen, ein, fall = null) {
    this.da = Math.min(1, this.da + dt / 1.8);
    const d = glatt(0, 1, this.da), s = ruhig ? 0 : 1, hochkant = k.B < k.H, tempo = this.tempo(), fahrt = fall === null ? Math.min(1, tempo / 420) : 1;
    // Meistens bleibt er Flieger. Nur ab und zu, bei längerer Ruhe, wird er für eine Weile zu etwas anderem.
    // Selbst gewählte Figuren bleiben, auch von Karte zu Karte, bis man wieder selbst losfliegt.
    const ruht = fall === null && d >= 1 && !this.kunst && this.schub < 0.12 && this.boost < 0.15 && (this.auto ? this.auto.steht : tempo < 95), vorher = this.ruheT;
    this.ruheT = ruht ? this.ruheT + dt : 0; this.gastT = Math.max(0, this.gastT - dt);
    if (vorher < 7 && this.ruheT >= 7 && !this.wahl && !ruhig && Math.random() < 0.35) this.gastT = 14 + Math.random() * 8;
    const eilig = fall !== null || (!this.auto && this.schub > 0.2) || this.boost > 0.3; if (eilig) { this.wahl = null; this.gastT = 0; }
    if (eilig || !this.kunst) this.soll = this.wahl || (this.gastT > 0 ? this.heim : 'flieger');
    if (this.figur !== this.soll) {
      this.fertig = ruhig ? 0 : Math.max(0, this.fertig - dt / (eilig ? 0.15 : 0.22)); if (!this.fertig) this.figur = this.soll;
    } else this.fertig = ruhig ? 1 : Math.min(1, this.fertig + dt / (ART[this.figur].dauer * (eilig ? 0.5 : 0.75)));
    const art = ART[this.figur], form = glatt(0.15, 1, this.fertig), blatt = 1 - glatt(0, 0.75, this.fertig), kranich = this.lebendig ? 1 : 0, frei = 1 - Math.min(1, this.schub * 2.2);
    this.steht += (Math.max(kranich * form, this.ruheT > 0.3 ? 0.8 : 0) - this.steht) * (1 - Math.exp(-dt * 5));

    // Mit Musik tanzt er: Zufall und eigenes Wippen treten zurück, die Choreografie übernimmt.
    const m = this.musik, mk = (m?.k || 0) * s, ohne = 1 - mk, tz = this.tanz;
    const platz = (fall !== null ? 0 : this.kunst ? 0.25 : mische(mische(1, 0.55, Math.min(1, Math.abs(this.schub) * 1.6 + this.boost)), 0.34, lesen)) * d;
    this.platz += (platz - this.platz) * (1 - Math.exp(-dt * 2.5)); if (m) tz.schritt(dt, m, this.platz * s, hochkant ? 0.5 : Math.min(1.35, k.B / k.H), !this.kunst && fall === null && this.boost < 0.2);
    // Böen stoßen den Flieger an, danach schwingt er nach.
    const unruhe = ohne * s * (1 - this.steht) * (1 - lesen) * (0.35 + 0.65 * fahrt);
    this.boe -= dt; if (this.boe <= 0) {
      this.boe = 0.9 + Math.random() * 2.4; const w = unruhe * (0.5 + Math.random());
      this.neigV[0] += zufall(2.6) * w; this.neigV[1] += zufall(2.2) * w; this.neigV[2] += zufall(6) * w; this.lageV[0] += zufall(24) * w; this.lageV[1] += zufall(17) * w;
    }
    const zz = ein.halten && ein.maus ? ein.zeige : [0, 0]; for (let i = 0; i < 2; i++) this.zeige[i] += (zz[i] - this.zeige[i]) * (1 - Math.exp(-dt * 4));
    const [zx, zy] = this.zeige, seit = Math.min(1.5, k.B / k.H);
    const zn = 0.13 * (1 - this.steht) + Math.max(-1, Math.min(1, this.wn)) * 0.5 + zy * 0.3 - this.boost * 0.07 + (Math.sin(zeit * 1.1) * 0.06 + Math.sin(zeit * 2.7 + 1) * 0.035) * unruhe;
    const zg = this.wg * 0.5 - zx * 0.4 + (Math.sin(zeit * 0.7) * 0.1 + Math.sin(zeit * 1.9) * 0.04) * unruhe;
    const zr = -this.wg * 1.05 + zx * 0.35 +  (Math.sin(zeit * 0.9) * 0.16 + Math.sin(zeit * 2.3 + 2) * 0.08) * unruhe + Math.sin(zeit * 0.8) * 0.06 * this.steht * s * ohne;
    [zn, zg, zr].forEach((z, i) => { this.neigV[i] += ((z - this.neig[i]) * 30 - this.neigV[i] * (ruhig ? 11 : 4.4)) * dt; this.neig[i] += this.neigV[i] * dt; });
    // Beim Lesen wartet er neben der Karte, so weit rechts, wie sie breit ist.
    const rand = 48 * Math.tan(k.weit / 2) * (k.B / k.H), neben = hochkant ? 7 : Math.min(rand - 6, Math.max(14, this.auto?.g ? (this.auto.g.s.w * 0.625 * 48) / this.auto.abst + 7 : 20));
    const ziel = [
      this.wg * -11 + zx * 15 * seit + Math.sin(zeit * 0.8) * 1.6 * unruhe + lesen * neben,
      (hochkant ? -14 : -11) + Math.max(-1, Math.min(1, this.wn)) * 8 + zy * 9 + Math.sin(zeit * 1.15) * 1.2 * unruhe + Math.sin(zeit * 1.9 - 0.9) * 0.7 * this.steht * s * ohne - lesen * (hochkant ? 10 : 7),
      -48 - this.schub * 11 - this.boost * 6 + this.steht * 3 + (1 - d) * 75];
    for (let i = 0; i < 3; i++) {
      if (this.da < 1) { this.lage[i] += (ziel[i] - this.lage[i]) * (1 - Math.exp(-dt * 6)); this.lageV[i] = 0; }
      else { this.lageV[i] += ((ziel[i] - this.lage[i]) * 13 - this.lageV[i] * (ruhig ? 7.2 : 4.6)) * dt; this.lage[i] += this.lageV[i] * dt; }
    }

    const [wegX, wegY, wegZ, mehrN, mehrR, mehrG] = this.kunststueck(dt, hochkant), sturz = fall === null ? 0 : Math.sin(Math.PI * glatt(0.1, 1, fall));
    const pendel = kranich * form * s * ohne * (art.nick > 1.2 ? Math.sin(zeit * 0.9) * 0.38 : Math.sin(zeit * 0.5) * 0.16);
    let n = this.neig[0] + mehrN + tz.n + mische(art.nick, 0.85, blatt) - sturz * 0.5, g = this.neig[1] + art.gier * form + pendel + mehrG + tz.g;
    let r = this.neig[2] + mehrR + tz.r + sturz * Math.sin(fall * 9) * 0.5 + (this.figur === 'drachen' ? Math.sin(zeit * 1.7) * 0.16 * form * s * ohne : 0);
    // Beim Umschauen bleibt er im Raum stehen, statt am Blick zu kleben.
    let gy = -this.blick[0] * frei, ny = -this.blick[1] * frei * 0.6;
    const drehen = (v) => {
      const x = v[0] * Math.cos(gy) + v[2] * Math.sin(gy), z = -v[0] * Math.sin(gy) + v[2] * Math.cos(gy);
      return [x, v[1] * Math.cos(ny) - z * Math.sin(ny), v[1] * Math.sin(ny) + z * Math.cos(ny)];
    };
    let L = drehen([this.lage[0] + wegX + tz.x, this.lage[1] + wegY + tz.y, this.lage[2] + wegZ + tz.z]); this.hinten = lesen > 0.5;
    if (this.kunst?.name === 'runde') {
      const q = this.runde(dt, k, L);
      if (q) { L = q.ort; this.hinten = q.hinten; g = mische(g + q.um, q.gier, q.e); n = mische(n, q.nick, q.e); r = mische(r, -0.75, q.e); gy *= 1 - q.e; ny *= 1 - q.e; }
    }
    const cg = Math.cos(g), sg = Math.sin(g), cn = Math.cos(n), sn = Math.sin(n), cr = Math.cos(r), sr = Math.sin(r);
    const R = [cg, 0, -sg], U = [sg * sn, cn, cg * sn], Z = drehen([sg * cn, -sn, cg * cn]);
    let X = drehen(R.map((v, i) => v * cr - U[i] * sr)), Y = drehen(U.map((v, i) => v * cr + R[i] * sr)), Q = Z;
    [L, X, Y, Q] = this.weich.schritt(dt, L, X, Y, Z);
    // Im Sturz ist der Blickwinkel noch eng: weiter weg rücken, damit er gleich groß bleibt.
    const q = Math.max(1, Math.tan(k.weit / 2) / Math.tan(k.fov / 2));
    this.matrix = new Float32Array([...X.map((v) => v * G), 0, ...Y.map((v) => v * G), 0, ...Q.map((v) => v * G), 0, L[0], L[1], L[2] * q, 1]);
    const biegen = mk * (0.16 * m.schlag + 0.05 * Math.sin(Math.PI * m.b)), last = this.boost * 0.16 - this.wn * 0.17 + Math.sin(zeit * 13) * 0.04 * unruhe * fahrt, schief = Math.max(-0.22, Math.min(0.22, this.neigV[2] * 0.05));
    // Jede Figur fliegt auf ihre Art: Kranich, Möwe und Rochen schlagen, der Drachen zittert im Wind. Unterwegs schneller.
    // Zur Musik fällt der Flügelschlag auf den Schlag: ein Abschlag je Takthälfte, im schnellen Flug doppelt so oft.
    const eigen = (this.figur === 'moewe' ? 2.6 : 2) + Math.min(1, tempo / 500) * 7; let w = eigen;
    if (mk) { const mal2 = tempo > 260 ? 2 : 1, soll = Math.PI * mal2 * m.b, ab = winkel(soll - this.takt); w = mische(eigen, Math.PI * mal2 + Math.max(-3, Math.min(3, ab * 2.5)), mk); }
    const takt = (this.takt += dt * w), schlag = Math.sin(takt) * s, nach = Math.sin(takt - 1.1) * s, puls = mische(1, art.gross, form);
    if (puls !== 1) for (let i = 0; i < 11; i++) if (i % 4 !== 3) this.matrix[i] *= puls;
    this.papier.formen(this.figur, this.fertig, art.schlag ? { wR: art.schlag * 1.5 * nach, wL: art.schlag * 1.5 * nach, schlag: art.schlag * schlag, fR: art.schlag * schlag, fL: art.schlag * schlag } : { fR: last - schief + biegen, fL: last + schief + biegen });
    // Ort auf dem Bildschirm, für Mauszeiger und Berührung
    this.sx = k.B / 2 + (L[0] / -L[2]) * (k.H / 2 / Math.tan(k.weit / 2)); this.sy = k.H / 2 - (L[1] / -L[2]) * (k.H / 2 / Math.tan(k.weit / 2)); this.sr = ((RADIUS * G * 0.75) / -L[2]) * (k.H / 2 / Math.tan(k.weit / 2));

    // Zwei feine Spuren von den Flügelspitzen. Der letzte Punkt klebt immer am Flügel.
    if (q > 1.12) { this.spuren = [[], []]; return; }
    this.spurT += dt; const neu = this.spurT > 0.028; if (neu) this.spurT = 0;
    this.papier.spitzen.forEach((t, i) => {
      const o = X.map((v, j) => (v * t[0] + Y[j] * t[1] + Q[j] * t[2]) * G + L[j]);
      const w = k.e.map((v, j) => v + k.r[j] * o[0] + k.u[j] * o[1] - k.f[j] * o[2]);
      if (!neu && this.spuren[i].length) this.spuren[i].pop(); this.spuren[i].push(w); if (this.spuren[i].length > SPUR) this.spuren[i].shift();
    });
  }
}

// Baut aus den Punkten einer Flügelspur ein Band, das immer zur Kamera zeigt.
export const SPUR = 64;
export function band(punkte, k, breite, aus) {
  const n = punkte.length; if (n < 3) return 0;
  for (let i = 0; i < n; i++) {
    const p = punkte[i], a = punkte[Math.max(0, i - 1)], b = punkte[Math.min(n - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], z = [k.e[0] - p[0], k.e[1] - p[1], k.e[2] - p[2]];
    const s = [d[1] * z[2] - d[2] * z[1], d[2] * z[0] - d[0] * z[2], d[0] * z[1] - d[1] * z[0]], f = i / (n - 1), w = (breite * (0.25 + 0.75 * f) * Math.min(1, 0.3 + (1 - f) * 9)) / (Math.hypot(...s) || 1);
    const t = -(z[0] * k.f[0] + z[1] * k.f[1] + z[2] * k.f[2]), h = f * f * glatt(6, 24, t);
    aus.set([p[0] + s[0] * w, p[1] + s[1] * w, p[2] + s[2] * w, h, p[0] - s[0] * w, p[1] - s[1] * w, p[2] - s[2] * w, h], i * 8);
  }
  return n * 2;
}

// Sucht nahe der Region einen freien Platz mit Blick hinein, damit man nicht in einem Gedicht landet.
export function einstieg(r, n = [0, 0, 1]) {
  let best = null, wert = -1e9; const nah = gedichte.filter((g) => g.r === r);
  for (let i = 0; i < 60; i++) {
    const w = i * 2.4, q = Math.sqrt(i / 60) * r.R * 0.3, tief = r.R * 0.42 + 300;
    const p = [r.X + n[0] * tief + Math.cos(w) * q * (1 - Math.abs(n[0])), r.Y + n[1] * tief + Math.sin(w) * q * (1 - Math.abs(n[1])), r.Z + n[2] * tief];
    let min = 1e9; for (const g of nah) min = Math.min(min, Math.hypot(g.X - p[0], g.Y - p[1], (g.Z - p[2]) * 0.8));
    const v = Math.min(min, 620) - q * 0.12; if (v > wert) { wert = v; best = p; }
  }
  return best;
}
