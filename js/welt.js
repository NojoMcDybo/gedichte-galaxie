// Wo alles steht: Jedes Gedicht und jede Wolke hat einen Platz auf der Karte (flach) und einen im Raum.
// "tiefe" läuft von 0 (Karte) bis 1 (Raum) und blendet dazwischen über.
import { REGIONEN, GEDICHTE } from './daten.js';
import { setzen, karteMalen, karteKleiner, karteGross, titelBogen, namenBogen, wortBogen } from './karten.js';

export const WEITE = 1.35;            // Der Raum ist etwas weiter als die Karte
const KARTE3 = 1.25;                  // und die Gedichte darin etwas größer
const TIEFEN = { innenschau: 0, liebe: -3600, alltag: 2700, tiere: -2700, dichten: 3300, positives: -4700, kinder: 2300, welt: -3900, musik: 3000, glaube: 300 };

export const glatt = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mische = (a, b, t) => a + (b - a) * t;
const zufall = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const farbe = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
for (const r of REGIONEN) { x0 = Math.min(x0, r.cx - r.r); x1 = Math.max(x1, r.cx + r.r); y0 = Math.min(y0, r.cy - r.r); y1 = Math.max(y1, r.cy + r.r); }
export const MASS = { b: x1 - x0, h: y1 - y0 };
const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;

export const regionen = REGIONEN.map((r, i) => {
  const x = r.cx - mx, y = my - r.cy;
  return { ...r, i, x, y, X: x * WEITE, Y: y * WEITE, Z: TIEFEN[r.key], R: r.r * WEITE, f: r.stops.map(farbe), a: farbe(r.accent) };
});
const nachName = new Map(regionen.map((r) => [r.key, r]));

export const gedichte = GEDICHTE.map((g, i) => {
  const r = nachName.get(g.cluster), z = zufall(g.id * 7919 + 13);
  const x = g.x - mx, y = my - g.y;
  const d = Math.min(1, Math.hypot(x - r.x, y - r.y) / r.r);
  // Goldener Schnitt: Nachbarn auf der Karte landen im Raum in verschiedener Tiefe.
  const lage = ((i * 0.61803398875) % 1) * 2 - 1;
  return {
    ...g, i, r, x, y, X: x * WEITE, Y: y * WEITE, Z: r.Z + lage * (260 + r.R * 0.62 * Math.sqrt(1 - d * d * 0.8)),
    dreh: (-g.rot * Math.PI) / 180, gier0: (z() - 0.5) * 1.5, nick0: (z() - 0.5) * 0.34, phase: z() * 6.28,
    gier: 0, nick: 0, stoss: [0, 0, 0], ebene: -1, auf: 0, glanz: 0, sicht: 0, px: 0, entf: 1e9,
    P: [x, y, 0], rx: [1, 0, 0], ry: [0, 1, 0], w: 0, h: 0, e: 1,
  };
});
// Reihenfolge zum Blättern innerhalb einer Region
export const reihen = new Map(regionen.map((r) => [r.key, gedichte.filter((g) => g.r === r).sort((a, b) => (a.seq ?? 1e5 + a.id) - (b.seq ?? 1e5 + b.id))]));

export class Welt {
  constructor(bild, sparsam) {
    this.bild = bild; this.sparsam = sparsam;
    this.saetze = setzen(gedichte, regionen);
    this.farben = new Float32Array(regionen.flatMap((r) => [...r.f[0], ...r.f[1], ...r.a]));
    this.puffs = this.wolkenBauen(sparsam ? 118 : 66);
    this.stufe = 1; this.nahW = 1; this.puffs.forEach((p, i) => { p.immer = (i * 5) % 8 < 5; p.da = 1; p.r = null; });
    const z = zufall(5);
    this.sterne = new Float32Array((sparsam ? 520 : 900) * 8);
    for (let i = 0; i < this.sterne.length; i += 8) {
      const c = z() * 2 - 1, w = z() * 6.283, s = Math.sqrt(1 - c * c), h = z(), t = z();
      this.sterne.set([s * Math.cos(w), s * Math.sin(w), c, 1.7 + h * h * h * 4.2, 0.8 + 0.2 * t, 0.86, 1 - 0.2 * t, 0.25 + 0.6 * z()], i);
    }
    this.staubN = sparsam ? 130 : 260;
    this.staub0 = Float32Array.from({ length: this.staubN * 4 }, () => z());
    this.staub = new Float32Array(this.staubN * 8); this.striche = new Float32Array(this.staubN * 8);
    this.dK = new Float32Array(gedichte.length * 28); this.dP = new Float32Array(gedichte.length * 8);
    this.dN = new Float32Array(regionen.length * 19);
    this.dW = [new Float32Array(this.puffs.length * 18), new Float32Array(this.puffs.length * 18)];
    this.nW = [0, 0]; this.nK = this.nP = this.nN = 0;
    this.grund = [[0, 0, 0], [0, 0, 0], [0, 0, 0]].map((_, i) => [...regionen[0].f[i]]);
    // Treibende Wörter
    this.wortN = sparsam ? 15 : 26; this.dO = new Float32Array(this.wortN * 19);
    this.schwebe = Array.from({ length: this.wortN }, () => ({ b: [z(), z(), z()], zelle: '', o: null, g: 34 + z() * 46, w: (z() - 0.5) * 0.7, r: null }));
    this.geklappt = [];
    this.fokus = null; this.zeiger = null; this.lesen = 0;
    this.hochladen();
  }

  // Alles, was auf der Grafikkarte liegt. Läuft nach einem Verlust der Grafikkarte noch einmal.
  hochladen() {
    const t = titelBogen(gedichte), n = namenBogen(regionen);
    // Hauptwörter mitten im Vers sind groß geschrieben: Daran sind sie zu erkennen.
    const liste = [];
    for (const r of regionen) {
      const alle = new Set(reihen.get(r.key).flatMap((g) => g.body.flatMap((v) => v.split(/\s+/).slice(1))).map((w) => w.replace(/[^A-Za-zÄÖÜäöüß]/g, '')).filter((w) => /^[A-ZÄÖÜ][a-zäöüß]{3,11}$/.test(w) && !/^(Dich|Dein|Mein|Sein|Ihre?|Ihn|Eure?|Euch|Dies|Doch|Wenn|Dann|Dass|Aber|Oder|Und|Nicht|Kein|Eine?|Dort|Jetzt|Auch|Noch|Nur|Wie|Was|Wer|Hier|Schon|Denn|Damit|Weil|Alles?|Sind|Wird|Hast|Habe?|Kann)(e|en|er|em|es)?$/.test(w)));
      const a = [...alle], schritt = Math.max(1, a.length / 16);
      for (let i = 0; i < a.length && i / schritt < 16; i += schritt) liste.push([a[Math.floor(i)], r]);
    }
    const w = wortBogen(liste.map((a) => a[0])); this.woerter = this.bild.bogen(w.bild); w.bild.width = 0;
    this.wortOrte = new Map(regionen.map((r) => [r, w.orte.filter((_, i) => liste[i][1] === r)]));
    this.titel = this.bild.bogen(t.bild); this.namen = this.bild.bogen(n.bild);
    this.titelOrte = t.orte; this.namenOrte = n.orte;
    t.bild.width = n.bild.width = 0; // Speicher sofort frei
    this.frei = Array.from({ length: this.bild.ebenen }, (_, i) => i);
    for (const g of gedichte) { g.ebene = -1; g.auf = 0; }
    this.arbeit = null; this.feinG = null;
  }

  wolkenBauen(teiler) {
    const aus = [];
    for (const r of regionen) {
      const z = zufall(r.i * 101 + 3), n = Math.max(7, Math.round(r.r / teiler));
      // Jede Region bekommt ein paar Arme und Buchten, damit ihre Wolke keine Kugel wird.
      const p1 = z() * 6.28, p2 = z() * 6.28, arm = (w) => 1 + 0.34 * Math.sin(w * 2 + p1) + 0.26 * Math.sin(w * 3 + p2);
      for (let k = 0; k < n; k++) {
        const c = z() * 2 - 1, w = z() * 6.283, q = Math.pow(z(), 0.55) * 0.86 * arm(w), s = Math.sqrt(1 - c * c) * q;
        const dx = s * Math.cos(w) * r.R, dy = s * Math.sin(w) * r.R, g = r.R * (0.26 + 0.52 * z() ** 1.5), st = 1 + z() * 0.75;
        aus.push({ X: r.X + dx, Y: r.Y + dy, Z: r.Z + c * q * r.R * 0.75, g, st, w: z() * 6.28, v: (k * 5 + r.i * 3) % 16, a: (0.13 + 0.17 * z()) * (this.sparsam ? 1.25 : 1),
          d: (z() - 0.5) * 0.03, bl: 0.16 + z() * 0.2, A: r.f[1].map((v, i) => mische(v, r.f[2][i], 0.35)), B: r.f[2].map((v, i) => mische(v, r.a[i], 0.55)), frei: false, t: 0 });
      }
    }
    // Schleier zwischen den Regionen, nur im Raum zu sehen
    const z = zufall(77);
    for (let k = 0; k < (this.sparsam ? 14 : 26); k++) {
      const r = regionen[k % 10], o = regionen[(k * 3 + 1) % 10], t = 0.3 + z() * 0.4;
      aus.push({ X: mische(r.X, o.X, t) + (z() - 0.5) * 2500, Y: mische(r.Y, o.Y, t) + (z() - 0.5) * 2500, Z: mische(r.Z, o.Z, t) + (z() - 0.5) * 3500,
        g: 1300 + z() * 1500, st: 1.3 + z() * 0.9, w: z() * 6.28, v: k % 3 ? 10 + (k % 6) : k % 10, a: 0.09 + z() * 0.07, d: (z() - 0.5) * 0.02, A: r.f[1], B: o.f[2], frei: true, t: 0 });
    }
    // Ferne Nebel ringsum: Sie wandern mit, damit man nie ins Leere schaut.
    const fern = this.sparsam ? 16 : 30;
    for (let k = 0; k < fern; k++) {
      const c = 1 - (2 * k + 1) / fern, w = k * 2.39996, s = Math.sqrt(1 - c * c), r = regionen[(k * 7) % 10];
      aus.push({ X: s * Math.cos(w) * 15000, Y: c * 13000, Z: s * Math.sin(w) * 15000, g: 5200 + z() * 4200, st: 1 + z() * 0.8, w: z() * 6.28, v: (k * 7) % 16, a: 0.2 + z() * 0.16,
        d: 0, A: r.f[1], B: r.f[2], frei: true, weit: true, t: 0 });
    }
    return aus;
  }

  // Berechnet einen Durchgang. Gibt true zurück, solange sich etwas bewegt.
  rechnen(dt, kam, tiefe, zeit, ruhig) {
    const u = tiefe, { e: E, f: F, r: R, u: U } = kam, skala = kam.skala, halbB = kam.B / 2, halbH = kam.H / 2;
    let lebt = false;
    // Musik: Akzente laufen als leise Welle vom Flieger nach außen durch Nebel, Karten und Punkte.
    const M = this.musik, mk = M && !ruhig ? M.k * u : 0, wiege = M ? (M.b * Math.PI) / 2 : 0;

    // Hintergrund nimmt langsam die Farben der Region an.
    const rg = this.region || regionen[0], kf = 1 - Math.exp(-dt * 2.2);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const d = rg.f[i][j] - this.grund[i][j]; this.grund[i][j] += d * kf; if (Math.abs(d) > 0.004) lebt = true; }

    // Wolken, hinten zuerst. Reihenfolge und Durchsicht hängen nur von der Entfernung ab, nicht vom Blickwinkel: So springt beim Umschauen nichts.
    let nah = 0, fern = 0; const [d0, d1] = this.dW, halb = Math.atan(Math.hypot(halbB, halbH) / skala), frei = glatt(0.02, 0.3, u);
    for (const p of this.puffs) {
      const k = p.frei ? 1 : mische(1 / WEITE, 1, u);
      p.x = p.X * k; p.y = p.Y * k; p.z = p.Z * u;
      if (p.weit) { p.x += E[0]; p.y += E[1]; p.z = p.Z + E[2]; }
      p.L = Math.hypot(p.x - E[0], p.y - E[1], p.z - E[2]);
      if (!u) p.r = null;
    }
    this.puffs.sort((a, b) => b.L - a.L);
    // Schwache Geräte lassen einen festen Teil der Wolken weg. Der blendet langsam aus, die übrigen werden etwas dichter.
    const weg = Math.min(1, dt / 1.6); this.nahW += Math.max(-weg, Math.min(weg, (this.stufe > 0 ? 1 : 0) - this.nahW));
    this.dichte = (this.dichte || 1) + ((this.stufe < 1 ? 1.5 : 1) - (this.dichte || 1)) * weg;
    for (const p of this.puffs) {
      p.da += Math.max(-weg, Math.min(weg, (p.immer || this.stufe >= 1 ? 1 : 0) - p.da)); const L = p.L; if (p.da <= 0 || L < 1) continue;
      const a = p.a * p.da * this.dichte * (p.frei ? u : 1) * mische(1, glatt(60, 750, L), u); if (a < 0.004) continue;
      let nx = (E[0] - p.x) / L, ny = (E[1] - p.y) / L, nz = (E[2] - p.z) / L;
      // Lage im Raum: schaut zum Betrachter, wird aber nur so weit nachgedreht wie nötig und rollt nicht mit.
      let [rx, ry, rz] = p.r || R, q = rx * nx + ry * ny + rz * nz; rx -= nx * q; ry -= ny * q; rz -= nz * q; q = Math.hypot(rx, ry, rz);
      if (q > 0.01) { rx /= q; ry /= q; rz /= q; if (u) { if (p.r) { p.r[0] = rx; p.r[1] = ry; p.r[2] = rz; } else p.r = [rx, ry, rz]; } } else [rx, ry, rz] = R;
      const k = p.frei ? 1 : mische(1 / WEITE, 1, u), puls = mk && !p.weit ? 1 + 0.02 * mk * M.laut : 1, g = p.g * k * puls;
      if (Math.acos(Math.max(-1, Math.min(1, -(nx * F[0] + ny * F[1] + nz * F[2])))) - Math.atan((g * 1.42 * p.st) / L) > halb) continue;
      let ux = ny * rz - nz * ry, uy = nz * rx - nx * rz, uz = nx * ry - ny * rx;
      if (frei < 1) { // zwischen flacher Karte und Raum weich überblenden
        const dreh = Math.atan2(rx * U[0] + ry * U[1] + rz * U[2], rx * R[0] + ry * R[1] + rz * R[2]) * frei, c = Math.cos(dreh), s = Math.sin(dreh);
        nx = mische(-F[0], nx, frei); ny = mische(-F[1], ny, frei); nz = mische(-F[2], nz, frei); q = Math.hypot(nx, ny, nz); nx /= q; ny /= q; nz /= q;
        rx = R[0] * c + U[0] * s; ry = R[1] * c + U[1] * s; rz = R[2] * c + U[2] * s; q = rx * nx + ry * ny + rz * nz; rx -= nx * q; ry -= ny * q; rz -= nz * q; q = Math.hypot(rx, ry, rz); rx /= q; ry /= q; rz /= q;
        ux = ny * rz - nz * ry; uy = nz * rx - nx * rz; uz = nx * ry - ny * rx;
      }
      const vorn = u * (1 - glatt(700, 1400, L)) * (1 - this.lesen * 0.8), w = p.w + (ruhig ? 0 : p.d * zeit * u), cw = Math.cos(w), sw = Math.sin(w), gx = g * p.st, gy = g / Math.sqrt(p.st);
      // Zur Musik wird der Nebel sachte heller. Ab und zu leuchtet eine Wolke langsam von innen auf.
      let licht = p.bl && u > 0 && !ruhig ? 1 + 0.9 * u * Math.max(0, Math.sin(zeit * p.bl + p.w * 9)) ** 8 : 1;
      if (mk) { const e = p.weit ? 6 : Math.min(6, L / 2400); licht *= 1 + mk * (0.18 * M.laut + (0.05 + 0.1 * M.tief) * (M.akzent(e - 0.2) + M.akzent(e) + M.akzent(e + 0.3)) / 3); }
      const setzen = (d, n, al) => {
        d[n] = p.x; d[n + 1] = p.y; d[n + 2] = p.z; d[n + 3] = al; d[n + 4] = gx * (rx * cw + ux * sw); d[n + 5] = gx * (ry * cw + uy * sw); d[n + 6] = gx * (rz * cw + uz * sw); d[n + 7] = p.v;
        d[n + 8] = gy * (ux * cw - rx * sw); d[n + 9] = gy * (uy * cw - ry * sw); d[n + 10] = gy * (uz * cw - rz * sw); d[n + 12] = p.A[0]; d[n + 13] = p.A[1]; d[n + 14] = p.A[2]; d[n + 15] = p.B[0] * licht; d[n + 16] = p.B[1] * licht; d[n + 17] = p.B[2] * licht;
      };
      if (vorn < 0.99) setzen(d0, fern++ * 18, a * (1 - vorn));
      // Vor den Gedichten bleiben Schwaden dünn, damit man lesen kann.
      if (vorn > 0.01 && this.nahW > 0) setzen(d1, nah++ * 18, a * vorn * 0.55 * this.nahW);
    }
    this.nW = [fern, nah];

    // Gedichte
    const wunsch = [];
    for (const g of gedichte) {
      const o = this.titelOrte[g.i], s = this.saetze[g.i];
      const eig = g === this.fokus ? 0.2 : 1, ak = mk ? mk * eig * M.akzent(Math.min(6, g.entf / 2400 || 0)) : 0, wg = mk ? mk * eig * (0.4 + 0.6 * M.laut) * Math.sin(wiege + g.phase * 0.35) : 0;
      const wipp = ruhig ? 0 : Math.sin(zeit * 0.5 + g.phase) * 9 * u + ak * 7 + wg * 7;
      const P = g.P;
      P[0] = mische(g.x, g.X, u) + g.stoss[0]; P[1] = mische(g.y, g.Y, u) + g.stoss[1] + wipp; P[2] = g.Z * u + g.stoss[2];
      const dx = E[0] - P[0], dy = E[1] - P[1], dz = E[2] - P[2], L = Math.hypot(dx, dy, dz);
      const t = -(dx * F[0] + dy * F[1] + dz * F[2]);
      g.entf = L; g.t = t; g.e = mische(1, KARTE3, u);
      // Gedichte drehen sich einem träge zu, je näher man kommt.
      if (u > 0.001) {
        const eigen = 1 - 0.9 * (g === this.fokus ? 1.1 : glatt(3600, 900, L));
        const N = g === this.fokus && this.fokusN; // geparkt: genau frontal
        const zg = N ? Math.atan2(N[0], N[2]) : (Math.atan2(dx, dz) + g.gier0 * eigen + (ruhig ? 0 : Math.sin(zeit * 0.21 + g.phase) * 0.12 * eigen)) * u;
        const zn = N ? Math.asin(N[1]) : (Math.asin(Math.max(-1, Math.min(1, dy / (L || 1)))) * 0.92 + g.nick0 * eigen) * u;
        const kd = u < 0.98 ? 1 : 1 - Math.exp(-dt * (g === this.fokus ? 4 : 2));
        let d = zg - g.gier; d = Math.atan2(Math.sin(d), Math.cos(d)); g.gier += d * kd; g.nick += (zn - g.nick) * kd;
      } else { g.gier = g.nick = 0; }
      // Fahrtwind: Wer dicht vorbeifliegt, bringt die Karten zum Schaukeln.
      const wind = this.wind > 0 && L < 750 && g !== this.fokus ? this.wind * (1 - L / 750) : 0;
      if (wind || g.wd || g.wv) {
        g.wv = (g.wv || 0) + (wind * 7 * (g.sx < halbB ? 1 : -1) - (g.wd || 0) * 20 - (g.wv || 0) * 1.7) * dt; g.wd = (g.wd || 0) + g.wv * dt;
        if (!wind && Math.abs(g.wd) + Math.abs(g.wv) < 0.002) g.wd = g.wv = 0;
      }
      // Wer zu nah kommt, schiebt Gedichte sanft beiseite.
      if (u > 0.98 && g !== this.fokus && t > -150 && t < 700) {
        let ax = P[0] - (E[0] + F[0] * t), ay = P[1] - (E[1] + F[1] * t), az = P[2] - (E[2] + F[2] * t); const q = Math.hypot(ax, ay, az) || 1;
        if (q < 300) { const k = ((300 - q) / q) * dt * 1.1; g.stoss[0] += ax * k; g.stoss[1] += ay * k; g.stoss[2] += az * k; }
      }
      const zur = Math.exp(-dt * 0.25); for (let i = 0; i < 3; i++) g.stoss[i] = u < 0.5 ? 0 : g.stoss[i] * zur;

      const px = t > 20 ? (230 * g.e * skala) / t : 0;
      g.px = px;
      const sx = (-(dx * R[0] + dy * R[1] + dz * R[2]) * skala) / t, sy = (-(dx * U[0] + dy * U[1] + dz * U[2]) * skala) / t;
      const drin = t > 20 && Math.abs(sx) < halbB + px * 1.3 && Math.abs(sy) < halbH + px * 2.2;
      g.sx = halbB + sx; g.sy = halbH - sy; g.drin = drin;
      if (px > 78 && (drin || L < 700)) wunsch.push(g);
      g.auf0 = drin && px > 88 && g.ebene >= 0 ? 1 : 0;
      if (g.auf0 && g.auf === 0 && u > 0.6) this.geklappt.push(g);
      if (g.auf !== g.auf0) { g.auf = g.auf0 > g.auf ? Math.min(1, g.auf + dt * 1.9) : Math.max(0, g.auf - dt * 2.6); lebt = true; }
      const gl = g === this.zeiger ? 1 : 0; if (Math.abs(gl - g.glanz) > 0.01) { g.glanz += (gl - g.glanz) * (1 - Math.exp(-dt * 10)); lebt = true; } else g.glanz = gl;

      const auf = glatt(0, 1, g.auf), lz = mische(Math.min(1.4, Math.max(1, 94 / Math.max(px, 1))), 1, u);
      const zuB = Math.max(o.w + 44, 150), zuH = o.h + 40, vH = (230 * s.h) / s.w;
      g.w = mische(zuB, mische(230, s.w, u), auf); g.h = mische(zuH, mische(Math.min(300, vH), s.h, u), auf);
      g.o = o; g.s = s; g.lz = lz; g.af = auf; g.ak = ak;
      g.schild = mische(glatt(46, 62, px), glatt(16, 34, px), u);
      g.sicht = drin ? g.schild * mische(1, glatt(70, 260, t), u) * (g === this.fokus ? (u < 0.5 ? 1 - this.lesen : 1)
        // Was zwischen einem und dem Gedicht schwebt, macht Platz.
        : mische(1, 1 - this.lesen * (this.fokus && t < this.fokus.t + 60 ? 1 : 0.6), u)) : 0;
      // Achsen der Karte im Raum
      const cg = Math.cos(g.gier), sg = Math.sin(g.gier), nk = g.nick + (g.wd || 0) * 0.7, cn = Math.cos(nk), sn = Math.sin(nk), w = g.dreh * mische(1, g === this.fokus ? 0 : 0.8, u) + (g.wd || 0) * 0.55 + wg * 0.03, c = Math.cos(w), si = Math.sin(w);
      const a0 = cg, a2 = -sg, b0 = -sg * sn, b1 = cn, b2 = -cg * sn;
      g.rx[0] = a0 * c + b0 * si; g.rx[1] = b1 * si; g.rx[2] = a2 * c + b2 * si;
      g.ry[0] = b0 * c - a0 * si; g.ry[1] = b1 * c; g.ry[2] = b2 * c - a2 * si;
    }
    // Namen der Regionen: auf der Karte in der Mitte, im Raum riesig über der Wolke
    let nN = 0;
    for (const r of regionen) {
      const o = this.namenOrte[r.i], m2 = kam.s2 || 0.05;
      const hoch = mische(0, r.R * 0.98, u), px = r.x * mische(1, WEITE, u), py = r.y * mische(1, WEITE, u) + hoch, pz = r.Z * u;
      const t = (px - E[0]) * F[0] + (py - E[1]) * F[1] + (pz - E[2]) * F[2];
      r.sicht = 0; if (t < 60) continue;
      const g2 = Math.min(500, Math.max(260, 15 / m2)), g3 = Math.max(r.R * 0.3, (15 * t) / skala), k = mische(g2, g3, u) / 116 / 2;
      const a2 = m2 < 0.12 ? 0.95 : mische(0.95, 0.1, glatt(0.12, 0.42, m2));
      const a = mische(a2, 0.8 * glatt(500, 1500, t), u) * (1 - this.lesen * 0.7);
      r.sicht = a; r.hw = o.w * k; r.hh = o.h * k;
      r.sx = halbB + (((px - E[0]) * R[0] + (py - E[1]) * R[1] + (pz - E[2]) * R[2]) * skala) / t; r.sy = halbH - (((px - E[0]) * U[0] + (py - E[1]) * U[1] + (pz - E[2]) * U[2]) * skala) / t;
      r.sw = (r.hw * skala) / t; r.sh = (r.hh * skala) / t;
      this.dN.set([px, py, pz, a, ...R, r.hw, ...U, r.hh, ...o.uv, ...r.a.map((v) => mische(mische(v, 1, 0.38), v, u))], nN++ * 19);
    }
    this.nN = nN;

    const reihe = gedichte.filter((g) => g.drin).sort((a, b) => b.t - a.t || a.i - b.i);
    this.reihe = reihe;
    let nK = 0, nP = 0, nT = 0;
    for (const g of reihe) {
      const { P, rx, ry, o, s, r } = g, k = 1 / (512 / s.k), hell = 1 - this.lesen * 0.6;
      // In der flachen Karte stehen Titel ohne Kasten, im Raum haben sie einen.
      const platte = mische(g.af, mische(0.62, g === this.fokus ? 0.9 + this.lesen * 0.1 : 0.9, g.af), u);
      if (g.sicht > 0.01) {
        this.dK.set([P[0], P[1], P[2], g.e, rx[0], rx[1], rx[2], g.sicht, ry[0], ry[1], ry[2], g.auf, g.w, g.h, g.auf > 0 ? g.ebene : -1, platte,
          s.w * k, (s.h * s.k) / 1024, s.h / s.w, r.i, ...o.uv, o.w * g.lz, o.h * g.lz, Math.min(1, g.glanz + g.ak * 0.3), g === this.feinG && g.auf > 0 ? 1 : 0], nK++ * 28);
      }
      let fernP = mische(1 - g.af, 1 - g.schild, u) * hell;
      // Punkte unter einem Regionsnamen treten zurück, damit er lesbar bleibt.
      if (u < 0.3 && g.schild < 0.5) for (const n of regionen) if (Math.abs(g.sx - n.sx) < n.sw && Math.abs(g.sy - n.sy) < n.sh) fernP *= 0.12;
      if (fernP > 0.02) {
        const hoch = mische((o.h * g.lz * 0.5 + 9) * g.schild, 0, u) * g.e, gr = mische(mische(Math.min(11, 2 + g.px * 0.8), 13, g.schild), 9, u) * (1 + 0.45 * g.ak) + g.glanz * 8;
        this.dP.set([P[0] + ry[0] * hoch, P[1] + ry[1] * hoch, P[2] + ry[2] * hoch, gr, ...r.a, fernP], nP++ * 8);
      }
    }
    this.nK = nK; this.nP = nP;

    if (this.vorrat(wunsch)) lebt = true;
    return lebt;
  }

  // Nur die nächsten Gedichte liegen ausgeschrieben im Speicher. Malen, Verkleinern und Hochladen
  // verteilen sich auf drei Durchgänge, damit der Flug dabei nicht stockt.
  vorrat(wunsch) {
    const j = this.arbeit;
    if (j) {
      if (!j.bilder) j.bilder = karteKleiner();
      else { this.bild.karteLaden(j.ebene, j.bilder); j.g.ebene = j.ebene; this.arbeit = null; }
      return true;
    }
    if (this.fokus && this.fokusN && !this.sparsam && this.feinG !== this.fokus && !this.arbeit) { this.feinG = this.fokus; this.bild.feinLaden(karteGross(this.saetze[this.fokus.i])); return true; }
    wunsch.sort((a, b) => (b === this.fokus) - (a === this.fokus) || b.px - a.px || a.entf - b.entf);
    // Auf der Karte sind alle gleich groß: dann zählt die Nähe zur Bildmitte.
    if (this.mitte) wunsch.sort((a, b) => Math.hypot(a.x - this.mitte[0], a.y - this.mitte[1]) - Math.hypot(b.x - this.mitte[0], b.y - this.mitte[1]));
    const soll = new Set(wunsch.slice(0, this.bild.ebenen));
    let neu = null; for (const g of soll) if (g.ebene < 0) { neu = g; break; }
    if (!neu) return false;
    if (!this.frei.length) {
      let weg = null;
      for (const g of gedichte) if (g.ebene >= 0 && !soll.has(g) && (!weg || g.px < weg.px)) weg = g;
      if (!weg) return false;
      this.frei.push(weg.ebene); weg.ebene = -1; weg.auf = 0;
    }
    karteMalen(this.saetze[neu.i]);
    this.arbeit = { g: neu, ebene: this.frei.pop(), bilder: null };
    return true;
  }

  // Wörter der aktuellen Region treiben um einen herum. Was hinten verschwindet, kommt vorn als neues Wort wieder.
  worteRechnen(kam, staerke, zeit) {
    const K = 2600, { e: E, r: R, u: U, f: F } = kam, r = this.region || regionen[0]; let n = 0;
    for (const s of this.schwebe) {
      const v = [0, 0, 0]; let zelle = '';
      for (let j = 0; j < 3; j++) { const q = s.b[j] * K + (j === 1 ? Math.sin(zeit * 0.12 + s.w * 9) * 60 : 0) - E[j], c = Math.floor((q + K / 2) / K); v[j] = q - c * K; zelle += c + ','; }
      if (zelle !== s.zelle) { s.zelle = zelle; const o = this.wortOrte.get(r); s.o = o[Math.floor(Math.random() * o.length)]; s.r = r; }
      const t = v[0] * F[0] + v[1] * F[1] + v[2] * F[2], L = Math.hypot(...v), a = staerke * 0.5 * glatt(1300, 750, L) * glatt(130, 420, t);
      if (a < 0.01 || !s.o) continue;
      const c = Math.cos(s.w), i = Math.sin(s.w);
      this.dO.set([E[0] + v[0], E[1] + v[1], E[2] + v[2], a, R[0] * c + U[0] * i, R[1] * c + U[1] * i, R[2] * c + U[2] * i, (s.g * s.o.v) / 2, U[0] * c - R[0] * i, U[1] * c - R[1] * i, U[2] * c - R[2] * i, s.g / 2, ...s.o.uv, ...s.r.a], n++ * 19);
    }
    return n;
  }

  // Bei hohem Tempo zieht sich der Staub zu Strichen.
  strichRechnen(n, v, staerke) {
    for (let i = 0; i < n; i++) { const o = i * 8, d = this.staub; this.striche.set([d[o], d[o + 1], d[o + 2], d[o + 7] * staerke, d[o] + v[0], d[o + 1] + v[1], d[o + 2] + v[2], 0], o); }
    return n * 2;
  }

  staubRechnen(E, staerke, ruhig) {
    const K = 1500, d = this.staub, b = this.staub0, M = this.musik, mk = M && !ruhig ? M.k : 0; let n = 0;
    // Zur Musik wiegt sich der Staub mit, und auf jedem Schlag glitzert ein anderer Teil davon.
    const w = M ? (M.b * Math.PI) / 4 : 0, o = mk ? [Math.sin(w) * 20 * mk, Math.sin(w * 2) * 11 * mk, Math.cos(w) * 20 * mk] : [0, 0, 0], dran = M ? Math.round(M.b) : 0, hell = mk ? 1 + 0.7 * mk * M.hell : 1;
    for (let i = 0; i < this.staubN; i++) {
      const v = [0, 1, 2].map((j) => { const q = (((b[i * 4 + j] * K - E[j] + o[j]) % K) + K) % K; return q - K / 2; });
      const L = Math.hypot(...v), a = glatt(K / 2, K / 4, L) * glatt(10, 60, L) * staerke, f = mk && (i + dran) % 5 === 0 ? mk * M.schlag : 0;
      if (a > 0.01) d.set([E[0] + v[0], E[1] + v[1], E[2] + v[2], (1.6 + b[i * 4 + 3] * 2.8) * (1 + 0.8 * f), 0.85, 0.88, 1, Math.min(1.6, a * hell * (1 + 0.9 * f))], n++ * 8);
    }
    return n;
  }
}
