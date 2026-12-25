// Choreografie des Gleiters: Figuren über je acht Schläge. Jede Figur ist eine Bahn; Neigung und Blickrichtung folgen aus ihr.
import { glatt, mische } from './welt.js';

const { sin, cos, PI, tanh, atan } = Math;
// q = Schläge seit Beginn der Figur (0 bis 10, die letzten zwei zum Überblenden), s = Seite. Einheiten wie vor der Kamera.
const BAHN = {
  wiegen: (q, s) => [6 * s * cos((PI * q) / 2), 1.5 * cos(PI * q), 0],
  welle: (q, s) => [5 * s * sin((PI * q) / 4), 3.2 * sin((PI * q) / 2), -3 * cos((PI * q) / 4)],
  acht: (q, s) => [9 * s * sin((PI * q) / 4), 2.7 * sin((PI * q) / 2), -4.5 + 4.5 * cos((PI * q) / 2)],
  kreis: (q, s) => [7 * s * cos((PI * q) / 2), 1.4 * sin((PI * q) / 4), -6.5 * sin((PI * q) / 2)],
  spirale: (q, s) => [3 * s * cos((PI * q) / 2), 5 * sin((PI * q) / 8) ** 2, -3 * sin((PI * q) / 2)],
  rolle: (q, s) => [9 * s * sin((PI * q) / 4), 2.4 * sin((PI * q) / 2), 0],
  verneigung: (q) => [0, -3.4 * sin((PI * q) / 8) ** 2, 0],
};
// Ganze Drehungen, die genau auf der nächsten Eins ankommen: [ab Schlag, bis Schlag]
const PIROUETTE = { spirale: [4, 8] }, FASSROLLE = { rolle: [6, 8] };
// Passend zum Bogen des Stücks: ruhig hinein, Höhepunkt bei zwei Dritteln, am Schluss eine Verneigung
const FOLGE = ['wiegen', 'wiegen', 'welle', 'acht', 'spirale', 'kreis', 'wiegen', 'welle', 'acht', 'spirale', 'kreis', 'rolle', 'welle', 'kreis', 'spirale', 'acht',
  'kreis', 'rolle', 'welle', 'acht', 'spirale', 'wiegen', 'kreis', 'rolle', 'welle', 'spirale', 'wiegen', 'welle', 'acht', 'verneigung', 'wiegen', 'wiegen', 'wiegen'];
const figur = (p) => FOLGE[Math.max(0, Math.min(FOLGE.length - 1, p))], seite = (p) => (p % 2 ? -1 : 1);

function bahn(b) {
  const p = Math.floor(b / 8), q = b - p * 8, w = glatt(0, 2, q), a = BAHN[figur(p)](q, seite(p)); if (w >= 1) return a;
  const v = BAHN[figur(p - 1)](q + 8, seite(p - 1)); return a.map((x, i) => mische(v[i], x, w));
}
const drehung = (tafel, p, q) => { const z = tafel[figur(p)]; return z && q > z[0] && q < z[1] ? 2 * PI * glatt(...z, q) * seite(p) : 0; };

export class Tanz {
  constructor() { this.mass = 0; this.voll = false; this.phrase = -1; this.x = this.y = this.z = this.n = this.g = this.r = 0; }

  // staerke: wie viel Raum der Tanz gerade hat (beim Lesen und Lenken weniger), breit: Platz zur Seite
  schritt(dt, m, staerke, breit, frei) {
    this.mass += (m.k * staerke * (0.5 + 0.5 * m.laut) - this.mass) * (1 - Math.exp(-dt * 2.2));
    const p = Math.floor(m.b / 8), q = m.b - p * 8; if (p !== this.phrase) { this.phrase = p; this.voll = false; }
    if (q < 3.9) this.voll = m.k > 0.6 && frei; // Pirouetten nur, wenn sie auch zu Ende getanzt werden
    if (this.mass < 0.002) { this.x = this.y = this.z = this.n = this.g = this.r = 0; return; }
    const h = 0.06, A = bahn(m.b - h), B = bahn(m.b), C = bahn(m.b + h), k = this.mass, f = [breit, 1, 1];
    const tempo = B.map((_, i) => ((C[i] - A[i]) / (2 * h)) * f[i] * k), zug = ((A[0] - 2 * B[0] + C[0]) / (h * h)) * breit * k;
    this.x = B[0] * breit * k; this.y = (B[1] + 3 * (m.hoehe - 0.5) - 1.1 * m.schlag) * k; this.z = B[2] * k;
    this.g = -atan(tempo[0] / 20) + (this.voll ? drehung(PIROUETTE, p, q) : 0);
    this.n = atan(tempo[1] / 16) + 0.09 * m.schlag * k - (figur(p) === 'verneigung' ? 0.6 * sin((PI * q) / 8) ** 2 * k : 0);
    this.r = 0.62 * tanh(zug / 20) + (this.voll ? drehung(FASSROLLE, p, q) : 0);
  }
}
