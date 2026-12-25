// Malt Text auf unsichtbare Zeichenflächen, die dann als Bild auf die Grafikkarte wandern.
// Rot = Deckkraft der Schrift, Grün = Anteil Akzentfarbe.

export const EBENE_B = 512, EBENE_H = 1024;
const RAND = 24, TITEL = 27, TEXT = 15, ZEILE = 22.5;
const F_TITEL = (px) => `500 ${px}px Fraunces, Georgia, serif`;
const F_TEXT = (px) => `400 ${px}px "Source Serif 4", Georgia, serif`;
const F_KOPF = (px) => `600 ${px}px Inter, system-ui, sans-serif`;

function flaeche(b, h) {
  const c = document.createElement('canvas');
  c.width = b; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#000'; x.fillRect(0, 0, b, h);
  return [c, x];
}

export async function schriftenLaden() {
  const alle = Promise.all([F_TITEL(27), F_TEXT(15), F_KOPF(11)].map((f) => document.fonts.load(f, 'Aäß…')));
  // Bei hängendem Netz lieber mit Ersatzschrift starten als gar nicht.
  await Promise.race([alle.catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
}

function umbrechen(x, text, breite, einzug = 0) {
  const aus = []; let z = '';
  for (const w of text.split(/\s+/)) {
    const neu = z ? z + ' ' + w : w;
    if (z && x.measureText(neu).width > breite - (aus.length ? einzug : 0)) { aus.push(z); z = w; } else z = neu;
  }
  if (z) aus.push(z);
  return aus;
}

// Legt fest, wie groß jede aufgeklappte Karte ist.
export function setzen(gedichte, regionen) {
  const [, x] = flaeche(8, 8);
  const name = new Map(regionen.map((r) => [r.key, r.name]));
  return gedichte.map((g) => {
    x.font = F_TEXT(TEXT);
    const lang = Math.max(...g.body.map((z) => x.measureText(z).width));
    const w = Math.min(430, Math.max(250, lang + 2 * RAND + 2));
    const zeilen = [];
    for (const z of g.body) umbrechen(x, z, w - 2 * RAND, 16).forEach((t, i) => zeilen.push([t, i ? 16 : 0]));
    x.font = F_TITEL(TITEL);
    const titel = umbrechen(x, g.title, w - 2 * RAND);
    const textAb = RAND + 24 + titel.length * 31 + 14;
    const h = textAb + zeilen.length * ZEILE + RAND;
    const kopf = name.get(g.cluster).toUpperCase() + (g.seq == null ? '' : ` · ${g.seq}`);
    return { w, h, zeilen, titel, kopf, textAb, k: Math.min(EBENE_B / w, EBENE_H / h) };
  });
}

let stufen = null;
// Malt eine Karte. karteKleiner() macht daraus zwei kleinere Fassungen, damit sie auch von weitem ruhig aussieht.
function beschriften(x, s, k) {
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = '#000'; x.fillRect(0, 0, x.canvas.width, x.canvas.height);
  x.setTransform(k, 0, 0, k, 0, 0);
  x.textBaseline = 'alphabetic';
  x.fillStyle = '#ff0'; x.font = F_KOPF(10.5);
  if ('letterSpacing' in x) x.letterSpacing = '1.7px';
  x.fillText(s.kopf, RAND, RAND + 9);
  if ('letterSpacing' in x) x.letterSpacing = '0px';
  x.fillStyle = '#f00'; x.font = F_TITEL(TITEL);
  s.titel.forEach((t, i) => x.fillText(t, RAND, RAND + 24 + 22 + i * 31));
  x.fillStyle = 'rgb(232,0,0)'; x.font = F_TEXT(TEXT);
  s.zeilen.forEach(([t, e], i) => x.fillText(t, RAND + e, s.textAb + 15 + i * ZEILE));
}

export function karteMalen(s) {
  stufen ||= [flaeche(EBENE_B, EBENE_H), flaeche(EBENE_B / 2, EBENE_H / 2), flaeche(EBENE_B / 4, EBENE_H / 4)];
  beschriften(stufen[0][1], s, s.k);
}

// Doppelt so fein: für das eine Gedicht, vor dem man gerade schwebt.
let gross = null;
export function karteGross(s) {
  gross ||= flaeche(EBENE_B * 2, EBENE_H * 2);
  beschriften(gross[1], s, s.k * 2);
  return gross[0];
}

export function karteKleiner() {
  for (let i = 1; i < 3; i++) stufen[i][1].drawImage(stufen[i - 1][0], 0, 0, stufen[i][0].width, stufen[i][0].height);
  return stufen.map((a) => a[0]);
}

// Ein großes Bild mit allen Titeln für Karte und geschlossene Gedichte.
export function titelBogen(gedichte) {
  const B = 2048, H = 4096, P = 32, f = TITEL / P;
  const [c, x] = flaeche(B, H);
  x.font = F_TITEL(P); x.fillStyle = '#fff'; x.textAlign = 'center';
  let px = 4, py = 4, reihe = 0;
  const orte = gedichte.map((g) => {
    const z = umbrechen(x, g.title, 264);
    const w = Math.ceil(Math.max(...z.map((t) => x.measureText(t).width))) + 12, h = z.length * 37 + 12;
    if (px + w > B - 4) { px = 4; py += reihe + 6; reihe = 0; }
    z.forEach((t, i) => x.fillText(t, px + w / 2, py + 34 + i * 37));
    const o = { uv: [px / B, py / H, w / B, h / H], w: w * f, h: h * f };
    px += w + 6; reihe = Math.max(reihe, h);
    return o;
  });
  return { bild: c, orte };
}

export function namenBogen(regionen) {
  const B = 1024, Z = 204;
  const [c, x] = flaeche(B, 2048);
  x.fillStyle = '#fff'; x.textAlign = 'center';
  const orte = regionen.map((r, i) => {
    x.font = F_TITEL(116);
    const w = Math.min(B - 8, Math.ceil(x.measureText(r.name).width) + 24), y = i * Z;
    x.fillText(r.name, B / 2, y + 114, B - 24);
    x.font = F_KOPF(30); x.globalAlpha = 0.75;
    if ('letterSpacing' in x) x.letterSpacing = '8px';
    x.fillText(`${r.count} POEMS`, B / 2 + 4, y + 180);
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    x.globalAlpha = 1;
    const wb = Math.max(w, 320);
    return { uv: [(B - wb) / 2 / B, y / 2048, wb / B, Z / 2048], w: wb, h: Z };
  });
  return { bild: c, orte };
}

// Einzelne Wörter aus den Gedichten, die im Raum als Sternenstaub treiben.
export function wortBogen(woerter) {
  const B = 2048, H = 1024;
  const [c, x] = flaeche(B, H);
  x.font = F_TITEL(44); x.fillStyle = '#fff';
  let px = 6, py = 4;
  const orte = [];
  for (const w of woerter) {
    const b = Math.ceil(x.measureText(w).width) + 14;
    if (px + b > B - 6) { px = 6; py += 62; }
    if (py + 58 > H) break;
    x.fillText(w, px + 7, py + 41);
    orte.push({ uv: [px / B, py / H, b / B, 58 / H], v: b / 58 }); px += b + 8;
  }
  return { bild: c, orte };
}
