// Ein quadratisches Blatt Papier und was man daraus falten kann.
// Einfache Figuren entstehen durch echte Knicke: Alles auf einer Seite einer Linie klappt um diese Linie.
// Der Kranich braucht verschränkte Knicke; dort hält eine Längenrechnung das Papier unterwegs undehnbar.
import { glatt, mische } from './welt.js';

const H = 10.5, R = H * Math.SQRT2, DICK = 0.018, W45 = Math.PI / 4;
export const RADIUS = R + 1.2;

// ---------- Einfache Knicke ----------
class Faltung {
  // schraeg: Das Blatt steht auf der Spitze. Die Knicke gelten dann in diesem gedrehten Bild.
  constructor(schraeg, bau) {
    const c = Math.SQRT1_2; this.dreh = schraeg ? W45 : 0; this.winkel = []; this.gruppe = []; this.namen = [];
    this.teile = [{ ecken: [[-H, -H], [H, -H], [H, H], [-H, H]], A: schraeg ? [c, -c, c, c, 0, 0] : [1, 0, 0, 1, 0, 0], det: 1, ops: [], lage: 0, z: [] }];
    bau(this); this.gruppen = Math.max(...this.gruppe) + 1; this.fertig();
  }

  // Knick entlang p–q, bewegt wird die Seite, auf der s liegt. grad < 180: bleibt geöffnet stehen.
  knick(gruppe, p, q, s, grad = 180, name = '') {
    const k = this.winkel.length, L = Math.hypot(q[0] - p[0], q[1] - p[1]); let n = [-(q[1] - p[1]) / L, (q[0] - p[0]) / L];
    if ((s[0] - p[0]) * n[0] + (s[1] - p[1]) * n[1] < 0) n = [-n[0], -n[1]];
    this.winkel.push((grad * Math.PI) / 180); this.gruppe.push(gruppe); this.namen.push(name);
    const neu = [], bewegt = [], voll = Math.abs(grad) === 180;
    for (const t of this.teile) {
      const [a, b, c, d, e, f] = t.A, w = t.ecken.map(([x, y]) => (a * x + b * y + e - p[0]) * n[0] + (c * x + d * y + f - p[1]) * n[1]);
      const teil = (vz) => {
        const aus = []; t.ecken.forEach((P, i) => {
          const j = (i + 1) % w.length, u = w[i] * vz, v = w[j] * vz; if (u >= -1e-6) aus.push(P);
          if ((u > 1e-6 && v < -1e-6) || (u < -1e-6 && v > 1e-6)) { const m = u / (u - v); aus.push([mische(P[0], t.ecken[j][0], m), mische(P[1], t.ecken[j][1], m)]); }
        }); return aus;
      };
      const kopie = (ecken) => ({ ...t, ecken, ops: [...t.ops], z: [...t.z] });
      if (Math.min(...w) < -1e-6) neu.push(kopie(teil(-1)));
      if (Math.max(...w) > 1e-6) {
        const x = kopie(teil(1)), px = p[0] - e, py = p[1] - f, dx = n[1], dy = -n[0]; // Achse so, dass +Winkel nach oben klappt
        x.ops.push({ k, p: [a * px + c * py, b * px + d * py], d: [a * dx + c * dy, b * dx + d * dy] });
        if (voll) {
          const s0 = 1 - 2 * n[0] * n[0], s1 = -2 * n[0] * n[1], s3 = 1 - 2 * n[1] * n[1], m = 2 * (p[0] * n[0] + p[1] * n[1]);
          x.A = [s0 * a + s1 * c, s0 * b + s1 * d, s1 * a + s3 * c, s1 * b + s3 * d, s0 * e + s1 * f + m * n[0], s1 * e + s3 * f + m * n[1]]; x.det = -t.det;
        }
        neu.push(x); bewegt.push(x);
      }
    }
    if (voll && bewegt.length) {
      const alle = this.teile.map((t) => t.lage), b = bewegt.map((t) => t.lage), oben = grad > 0, hi = Math.max(...alle), lo = Math.min(...alle), bh = Math.max(...b), bl = Math.min(...b);
      for (const t of bewegt) t.lage = oben ? hi + 1 + bh - t.lage : lo - 1 - (t.lage - bl);
    }
    this.teile = neu; for (const t of neu) t.z.push(t.det * t.lage * DICK);
    return this;
  }
  beide(gruppe, p, q, s, grad, name = '') { const m = ([x, y]) => [-x, y]; return this.knick(gruppe, p, q, s, grad, name + 'R').knick(gruppe, m(p), m(q), m(s), grad, name + 'L'); }

  fertig() {
    this.zahl = 0; for (const t of this.teile) { t.raum = t.ecken.map(() => [0, 0, 0]); this.zahl += t.ecken.length - 2; }
    this.t = new Float32Array(this.winkel.length); this.w = new Float32Array(this.winkel.length);
  }

  formen(s, mehr) {
    const n = this.gruppen;
    this.winkel.forEach((v, k) => {
      const a = this.gruppe[k] / n; this.w[k] = glatt(a, a + 1 / n, s); this.t[k] = this.w[k] * (v + (mehr?.[this.namen[k]] || 0));
    });
    for (const t of this.teile) {
      let z = 0; for (let k = 0; k < t.z.length; k++) z += (t.z[k] - (k ? t.z[k - 1] : 0)) * this.w[k];
      t.ecken.forEach(([x, y], i) => {
        let a = x, b = y, c = z;
        for (let j = t.ops.length - 1; j >= 0; j--) {
          const o = t.ops[j], w = this.t[o.k]; if (!w) continue;
          const px = a - o.p[0], py = b - o.p[1], co = Math.cos(w), si = Math.sin(w), l = (px * o.d[0] + py * o.d[1]) * (1 - co);
          a = o.p[0] + px * co + o.d[1] * c * si + o.d[0] * l; b = o.p[1] + py * co - o.d[0] * c * si + o.d[1] * l; c = c * co + (o.d[0] * py - o.d[1] * px) * si;
        }
        const r = t.raum[i]; r[0] = a; r[1] = b; r[2] = c;
      });
    }
  }

  dreiecke(tun) { for (const t of this.teile) for (let i = 2; i < t.raum.length; i++) tun(t.raum[0], t.raum[i - 1], t.raum[i], 0, i === t.raum.length - 1 ? 0 : 1, i === 2 ? 0 : 1); }
}

// ---------- Kranich ----------
const TIEF = 1 - Math.SQRT1_2; // Höhe des Knicks, an dem die Flügel hängen (Blattdiagonale = 2)
class Kranich {
  constructor() {
    this.dreh = W45; this.p = []; this.eben = []; this.namen = {};
    const punkt = (name, x, f) => { this.namen[name] = this.p.length; this.p.push([0, 0, 0]); this.eben.push([x, f]); };
    punkt('O', 0, 0);
    this.beine = [1, -1].map((f) => {
      const hals = f > 0, phi = hals ? -0.24 : -0.5, psi = hals ? 0.3 : 0, q = 0.42, q2 = hals ? 0.8 : 0.7;
      const schnitt = (y, w) => (TIEF - y + Math.tan(w) * TIEF) / (Math.tan(w) * TIEF - Math.SQRT1_2); // Knick trifft die Papierkante des Halses
      const t1 = schnitt(q, phi), t2 = schnitt(q2, hals ? 2 * phi - psi : phi);
      punkt('N' + f, 0, f); punkt('Q' + f, 0, q * f); punkt('q' + f, 0, q2 * f);
      for (const x of [1, -1]) {
        const P = [TIEF * x, TIEF * f], M = [0.5 * x, 0.5 * f], zu = (A, t) => [A[0] * (1 - t), mische(A[1], f, t)], e = (l) => 1 - (1 - l) * Math.SQRT2;
        punkt('P' + f + x, ...P); punkt('M' + f + x, ...M); punkt('R' + f + x, ...zu(P, t1)); punkt('r' + f + x, ...zu(P, t2)); punkt('E' + f + x, ...zu(M, e(q))); punkt('e' + f + x, ...zu(M, e(q2)));
      }
      return { f, hals, phi, psi, q, q2, t1, t2, e1: e0(q), e2: e0(q2) };
    });
    for (const x of [1, -1]) { punkt('W' + x, x, 0); punkt('H' + x, TIEF * x, 0); }
    const netz = []; const drei = (...n) => {
      let i = n.map((m) => this.namen[m]); const [a, b, c] = i.map((j) => this.eben[j]);
      if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) i = [i[0], i[2], i[1]]; netz.push(i);
    };
    for (const f of [1, -1]) for (const x of [1, -1]) {
      const N = 'N' + f, Q = 'Q' + f, q = 'q' + f, [P, M, Z, z, E, e] = ['P', 'M', 'R', 'r', 'E', 'e'].map((n) => n + f + x), W = 'W' + x, h = 'H' + x;
      drei('O', Q, Z); drei('O', Z, P); drei(Q, q, z); drei(Q, z, Z); drei(q, N, z); drei(P, Z, E); drei(P, E, M); drei(Z, z, e); drei(Z, e, E); drei(z, N, e); drei('O', P, h); drei(h, P, W); drei(W, P, M);
    }
    this.netz = netz; this.zahl = netz.length;
    const kanten = new Map(); for (const t of netz) for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3]; kanten.set(Math.min(a, b) * 99 + Math.max(a, b), [a, b]); }
    this.kanten = [...kanten.values()].map(([a, b]) => [a, b, Math.hypot(this.eben[a][0] - this.eben[b][0], this.eben[a][1] - this.eben[b][1])]);
  }

  // x seitlich, y hoch, f nach vorn; Blattmitte = Rücken
  formen(s, mehr) {
    const zu = glatt(0, 0.32, s), falz = glatt(0.27, 0.55, s), bein = glatt(0.5, 0.78, s), kopf = glatt(0.7, 0.9, s), breit = glatt(0.72, 1, s);
    const N = this.namen, set = (n, x, y, f) => { const p = this.p[N[n]]; p[0] = x; p[1] = y; p[2] = f; };
    const al = zu * Math.PI / 2, ca = Math.cos(al), sa = Math.sin(al), amp = Math.hypot(ca * Math.SQRT1_2, sa), be = Math.acos(Math.min(1, Math.SQRT1_2 / amp)) * -1 + Math.atan2(sa, ca * Math.SQRT1_2);
    const cb = Math.cos(be) * Math.SQRT1_2, sb = Math.sin(be) * Math.SQRT1_2, platt = glatt(0.7, 1, zu);
    set('O', 0, 0, 0);
    // Flügel: hängen erst unten, klappen dann nach oben und zuletzt zur Seite
    const g = falz * Math.PI * 0.98, e = breit * (Math.PI / 2 - 0.12 + (mehr?.schlag || 0));
    for (const x of [1, -1]) {
      const hx = x * mische(TIEF * ca, 0.05, zu), hy = -TIEF * sa, w = g - e;
      set('H' + x, hx, hy, 0); set('W' + x, hx + x * Math.SQRT1_2 * mische(ca, Math.sin(w), zu), hy - Math.SQRT1_2 * mische(sa, Math.cos(w), zu), 0);
    }
    for (const b of this.beine) {
      const f = b.f, ny = -sa, nf = ca * f, az = mische(Math.SQRT1_2, 0.06, platt), af = Math.sqrt(1 - az * az);
      const hoch = (y, v, name, x, ab) => { // Punkte jenseits des Knicks schwenken nach oben
        if (ab && bein > 0) [y, v] = schwenk(y, v * (1 - 2 * bein), // der Hals stülpt sich dabei um
          -b.q, 0, Math.PI + 2 * b.phi, bein);
        if (ab > 1 && b.hals && kopf > 0) { const m = [-b.q + (b.q2 - b.q) * Math.sin(Math.PI / 2 + 2 * b.phi), (b.q2 - b.q) * Math.cos(Math.PI / 2 + 2 * b.phi)]; [y, v] = schwenk(y, v, ...m, 2 * b.psi - Math.PI - 4 * b.phi, kopf); }
        set(name, x, y, v * f);
      };
      hoch(ny * b.q, ca * b.q, 'Q' + f, 0, 0); hoch(ny * b.q2, ca * b.q2, 'q' + f, 0, 1); hoch(ny, ca, 'N' + f, 0, 2);
      for (const x of [1, -1]) {
        const M0 = [cb * az * x, -sb, cb * af], P = [M0[0] * 2 * TIEF, M0[1] * 2 * TIEF, M0[2] * 2 * TIEF]; if (zu > 0.99) P[0] = 0.045 * x;
        const m = glatt(0, 0.6, falz), M = [mische(M0[0], 0.03 * x, m), mische(M0[1], -TIEF - 0.015, m), mische(M0[2], 0.004, m)];
        const an = (A, t, y) => [mische(A[0], 0.012 * x * y, t), mische(A[1], ny, t), mische(A[2], ca, t)];
        const Z = an(P, b.t1, 1), z = an(P, b.t2, 1), E = an(M, b.e1, 2), k = an(M, b.e2, 2);
        set('P' + f + x, P[0], P[1], P[2] * f); set('M' + f + x, M[0], M[1], M[2] * f);
        hoch(Z[1], Z[2], 'R' + f + x, Z[0], 0); hoch(z[1], z[2], 'r' + f + x, z[0], 1); hoch(E[1], E[2], 'E' + f + x, E[0], 0); hoch(k[1], k[2], 'e' + f + x, k[0], 1);
      }
    }
    if (s > 0.01 && s < 0.99) for (let n = 0; n < 16; n++) for (const [a, b, l] of this.kanten) {
      const A = this.p[a], B = this.p[b], x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], d = Math.hypot(x, y, z) || 1e-6, k = ((d - l) / d) * 0.5;
      A[0] += x * k; A[1] += y * k; A[2] += z * k; B[0] -= x * k; B[1] -= y * k; B[2] -= z * k;
    }
    this.raum ||= this.p.map(() => [0, 0, 0]);
    this.p.forEach((p, i) => { const r = this.raum[i]; r[0] = p[0] * R; r[1] = p[2] * R; r[2] = p[1] * R; });
  }
  dreiecke(tun) { for (const t of this.netz) tun(this.raum[t[0]], this.raum[t[1]], this.raum[t[2]], 0, 0, 0); }
}
const e0 = (l) => 1 - (1 - l) * Math.SQRT2;
function schwenk(y, f, y0, f0, um, t) { const a = um * t, c = Math.cos(a), s = Math.sin(a), dy = y - y0, df = f - f0; return [y0 + dy * c + df * s, f0 + df * c - dy * s]; }

// ---------- Figuren ----------
const r = R, FIGUREN = {
  flieger: () => new Faltung(false, (f) => f
    .beide(0, [0, H], [H, 0], [H, H]).beide(1, [0, H], [0.8284 * H, -H], [H, 0])
    .beide(2, [0, H], [0, -H], [H, 0], 76, 'kiel').beide(2, [0, H], [0.2 * H, -H], [H, 0], -68, 'f')),
  kranich: () => new Kranich(),
  moewe: () => new Faltung(true, (f) => f
    .knick(0, [-r, 0], [r, 0], [0, r]).knick(1, [-r, -0.4 * r], [r, -0.4 * r], [0, -r])
    .beide(2, [0, r], [0, -r], [r, 0], 30, 'f')),
  // Stuntgleiter: stumpfe Nase, breite Flügel, hochgestellte Spitzen
  gleiter: () => new Faltung(false, (f) => f
    .beide(0, [0, H], [H, 0], [H, H]).knick(1, [-H, 0.45 * H], [H, 0.45 * H], [0, H])
    .beide(2, [0, H], [0, -H], [H, 0], 72, 'kiel').beide(2, [0.15 * H, H], [0.15 * H, -H], [H, 0], -65, 'f').beide(2, [0.74 * H, H], [0.74 * H, -H], [H, 0], 58)),
  drachen: () => new Faltung(true, (f) => f
    .beide(0, [0, -r], [0.5858 * r, 0.4142 * r], [r, 0]).beide(1, [0, r], [0, -r], [r, 0], 11, 'f')),
  // Rochen: Die Flügel schlagen in zwei Gliedern, das äußere zieht nach.
  rochen: () => new Faltung(true, (f) => f
    .knick(0, [-r, 0.5 * r], [r, 0.5 * r], [0, r]).beide(1, [0.2 * r, r], [0.2 * r, -r], [r, 0], 8, 'f').beide(1, [0.58 * r, r], [0.58 * r, -r], [r, 0], 8, 'w')),
};
// mitte: Schwerpunkt der fertigen Figur; nick/gier: wie sie sich zeigt; dauer: Sekunden zum Falten; gross: rückt fertig etwas näher; schlag: Flügelschlag
export const ART = {
  flieger: { mitte: [0, 0, 1.2], gross: 1, nick: 0, gier: 0, dauer: 0.6 },
  kranich: { mitte: [0, 0, -0.2 * R], schlag: 0.42, gross: 1.42, nick: 0, gier: 0.75, dauer: 1.25 },
  moewe: { mitte: [0, -0.1 * R, 1], schlag: 0.5, gross: 1, nick: 1, gier: 0.35, dauer: 0.7 },
  gleiter: { mitte: [0, -0.28 * H, 0.9], schlag: 0, gross: 1.05, nick: 0.1, gier: 0, dauer: 0.75 },
  drachen: { mitte: [0, 0, 0], schlag: 0.1, gross: 0.92, nick: 1.1, gier: 0.2, dauer: 0.6 },
  rochen: { mitte: [0, -0.15 * R, 0], schlag: 0.36, gross: 0.95, nick: 0.6, gier: 0.25, dauer: 0.6 },
};
export const HAUSTIERE = ['kranich', 'moewe', 'rochen', 'drachen', 'gleiter'];

export class Papier {
  constructor() { this.fertig = {}; this.daten = new Float32Array(120 * 27); this.zahl = 0; this.spitzen = [[-7, 0, 7], [7, 0, 7]]; }
  figur(name) { return (this.fertig[name] ||= FIGUREN[name]()); }

  // s: 0 flaches Blatt, 1 fertige Figur. Ergebnis: x rechts, y oben, z nach hinten
  formen(name, s, mehr) {
    const f = this.figur(name), m = ART[name].mitte, k = glatt(0.1, 0.9, s); f.formen(s, mehr);
    const w = f instanceof Kranich ? -f.dreh * (1 - glatt(0, 0.35, s)) : f.dreh * glatt(0, 0.7, s), c = Math.cos(w), si = Math.sin(w), d = this.daten;
    let o = 0, li = 1e9, re = -1e9;
    const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], stelle = (q, p) => { q[0] = p[0] * c - p[1] * si - m[0] * k; q[1] = p[2] - m[2] * k; q[2] = -(p[0] * si + p[1] * c - m[1] * k); };
    f.dreiecke((a, b, e, ka, kb, kc) => {
      stelle(A, a); stelle(B, b); stelle(C, e);
      const u0 = B[0] - A[0], u1 = B[1] - A[1], u2 = B[2] - A[2], w0 = C[0] - A[0], w1 = C[1] - A[1], w2 = C[2] - A[2], n0 = u1 * w2 - u2 * w1, n1 = u2 * w0 - u0 * w2, n2 = u0 * w1 - u1 * w0;
      const kn = [ka, kb, kc]; [A, B, C].forEach((p, i) => {
        d[o++] = p[0]; d[o++] = p[1]; d[o++] = p[2]; d[o++] = n0; d[o++] = n1; d[o++] = n2; for (let j = 0; j < 3; j++) d[o++] = j === i ? 1 : kn[j];
        if (p[0] < li - 0.01) { li = p[0]; this.spitzen[0] = [...p]; } if (p[0] > re + 0.01) { re = p[0]; this.spitzen[1] = [...p]; }
      });
    });
    this.zahl = o; return this;
  }
}
