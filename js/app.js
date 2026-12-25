// Ablauf: Eingaben, Karte, Fall, Flug, Lesen.
import { Bild } from './bild.js';
import { schriftenLaden } from './karten.js';
import { Welt, regionen, gedichte, reihen, MASS, glatt, mische } from './welt.js';
import { Kamera, Flug, Fall, einstieg, band, SPUR, G } from './flug.js';
import { Klang } from './klang.js';
import { Musik } from './musik.js';
import { RADIUS } from './papier.js';

const $ = (id) => document.getElementById(id);
const TON = { heiter: ['light', '#f6c945'], nachdenklich: ['reflective', '#7aa0d8'], bissig: ['biting', '#e0603e'], zaertlich: ['tender', '#f087a8'] };
const grob = matchMedia('(pointer: coarse)').matches;
// iPads melden sich als Mac, haben aber einen Berührungsbildschirm. Sie sind stark genug für die volle Ausstattung.
const apfel = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
const tablet = Math.min(screen.width, screen.height) >= 700;
const sparsam = apfel ? !tablet : grob || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
const ruheFrage = matchMedia('(prefers-reduced-motion: reduce)');

const leinwand = $('bild');
let bild, welt;
const kam = new Kamera(), flug = new Flug(), klang = new Klang(), musik = new Musik('./musik/the-spaces-between.m4a', () => klang.kontext());
flug.musik = musik;
let modus = 'karte';                       // karte | fall | flug | steigen
let tiefe = 0, zeit = 0, fall = null, lesen = 0, offen = null;
const karte = { x: 0, y: 0, s: 0.06, vx: 0, vy: 0, fahrt: null };
const maus = { x: 0, y: 0, da: false, seit: 99 };
const ein = { x: 0, y: 0, schub: 0, stoss: 0, boost: false, halten: false, maus: false, richt: null, blick: [0, 0], zeige: [0, 0] };
const tasten = new Set();

// ---------- Bildschirm ----------
const HOECHST = Math.min(devicePixelRatio || 1, apfel && !tablet ? 2.5 : 2), TIEFST = apfel ? 1 : 0.7;
let schaerfe = Math.min(HOECHST, apfel ? Math.sqrt(5.7e6 / (innerWidth * innerHeight)) : grob ? 1.25 : 1.5), decke = HOECHST;
// Platz für Suchfeld oben und Knöpfe unten bleibt frei.
const passend = () => Math.min((kam.B - (kam.B < 720 ? 44 : 20)) / MASS.b, (kam.H - (kam.B < 720 ? 210 : 158)) / MASS.h);
const mitteY = () => (kam.B < 720 ? -30 : -14) / passend() * -1;

function messen() {
  const vorher = passend(), war = karte.s <= vorher * 1.02;
  kam.B = innerWidth; kam.H = innerHeight;
  if (war || karte.s < passend()) Object.assign(karte, { x: 0, y: mitteY(), s: passend(), fahrt: null });
  bild.groesse(kam.B, kam.H, schaerfe); if (flug.auto?.g) flug.rahmen(flug.auto, kam);
  wecken();
}

// Passt die Schärfe an das Gerät an: ruckelt es, wird das Bild etwas gröber statt langsamer.
// Im Stromsparmodus zeigen iPhone und iPad aber grundsätzlich nur 30 Bilder je Sekunde. Dann hilft ein gröberes Bild nichts,
// also: zwei Stufen herunter, und wenn das nichts bringt, zurück zur vollen Schärfe.
const takte = []; let ruhigSeit = 0, probe = null, grenze = 21.5;
function schaerfen(r) { schaerfe = r; bild.groesse(kam.B, kam.H, r); }
function takten(ms) {
  if (modus === 'karte' || ms > 250) return;
  takte.push(ms); if (takte.length < (probe ? 30 : 45)) return;
  const mitte = takte.sort((a, b) => a - b)[Math.floor(takte.length * 0.6)]; takte.length = 0;
  if (mitte < 19) grenze = 21.5;
  if (mitte > grenze) {
    ruhigSeit = 0; const fest = mitte > 30 && mitte < 39; probe ||= { schaerfe, decke, mitte };
    if (fest && mitte > probe.mitte * 0.9 && schaerfe <= Math.max(TIEFST, probe.schaerfe * 0.55) * 1.01) { decke = probe.decke; grenze = 42; schaerfen(probe.schaerfe); probe = null; return; }
    if (schaerfe > TIEFST * 1.05) { decke = Math.min(decke, schaerfe * 0.97); schaerfen(Math.max(TIEFST, schaerfe * (fest ? 0.72 : Math.max(0.72, Math.min(0.88, Math.sqrt(17 / mitte)))))); } else if (welt.stufe > 0) welt.stufe -= 0.5;
  } else { probe = null; if (mitte < 19 && ++ruhigSeit > 4 && schaerfe * 1.12 < decke) { ruhigSeit = 0; schaerfen(schaerfe * 1.12); } }
}

// ---------- Karte ----------
const lesbar = () => 230 * karte.s > 46; // ab hier stehen die Titel ausgeschrieben auf der Karte
function fahren(x, y, s, ms = 850, fertig) {
  karte.vx = karte.vy = 0;
  if (ruheFrage.matches) ms = 1;
  karte.fahrt = { x0: karte.x, y0: karte.y, s0: karte.s, x, y, s, ms, t: 0, fertig }; wecken();
}
function karteSchritt(dt) {
  const f = karte.fahrt;
  if (f) {
    f.t = Math.min(1, f.t + (dt * 1000) / f.ms); const e = glatt(0, 1, f.t);
    karte.s = Math.exp(mische(Math.log(f.s0), Math.log(f.s), e));
    const w = Math.abs(f.s / f.s0 - 1) < 0.05 ? e : (1 / karte.s - 1 / f.s0) / (1 / f.s - 1 / f.s0);
    karte.x = mische(f.x0, f.x, w); karte.y = mische(f.y0, f.y, w);
    if (f.t >= 1) { karte.fahrt = null; f.fertig?.(); }
    return true;
  }
  if (!finger.size && Math.hypot(karte.vx, karte.vy) * karte.s > 4) {
    karte.x += karte.vx * dt; karte.y += karte.vy * dt; const r = Math.exp(-dt * 3.4); karte.vx *= r; karte.vy *= r; grenzen(); return true;
  }
  return false;
}
function grenzen() {
  karte.s = Math.min(2.6, Math.max(passend() * 0.92, karte.s));
  const b = MASS.b / 2, h = MASS.h / 2; karte.x = Math.max(-b, Math.min(b, karte.x)); karte.y = Math.max(-h, Math.min(h, karte.y));
}
function zoomen(x, y, faktor) {
  const s0 = karte.s, dx = x - kam.B / 2, dy = kam.H / 2 - y; karte.fahrt = null;
  karte.s *= faktor; grenzen(); karte.x += dx / s0 - dx / karte.s; karte.y += dy / s0 - dy / karte.s; grenzen(); wecken();
}
const aufKarte = (x, y) => [karte.x + (x - kam.B / 2) / karte.s, karte.y + (kam.H / 2 - y) / karte.s];
const naechste = (x, y) => regionen.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
// Auf großen Bildschirmen gleich so nah heran, dass die Titel lesbar sind.
const regionMass = (r) => Math.max(kam.B >= 720 && kam.H >= 520 ? 0.3 : 0, Math.min(1.2, Math.min(kam.B, kam.H) / (2 * (r.r + 260))));

// ---------- Wechsel zwischen Karte und Raum ----------
async function ueberblenden(tun) { leinwand.classList.add('weg'); await new Promise((r) => setTimeout(r, 260)); tun(); leinwand.classList.remove('weg'); }

function hineinfallen() {
  if (modus !== 'karte') return;
  zuklappen(); karte.fahrt = null; karte.vx = karte.vy = 0;
  const r = karte.s < passend() * 1.3 ? regionen[0] : naechste(karte.x, karte.y);
  const p = einstieg(r); welt.region = r;
  const sturzDauer = ruheFrage.matches ? 0.01 : musik.an ? 5.37 : 5; // mit Musik endet der Sturz auf der Eins des zweiten Takts
  klang.wecken(); musik.start(true); if (!ruheFrage.matches) klang.sturz(sturzDauer);
  flug.start(p); ein.blick = [0, 0]; maus.da = false;
  fall = new Fall(karte, { p, gier: 0, nick: 0 }, false, sturzDauer);
  if (ruheFrage.matches) ueberblenden(() => setzeModus('fall')); else setzeModus('fall');
}
function auftauchen() {
  if (modus === 'karte') { zuklappen(); fahren(0, mitteY(), passend(), 700); return; }
  if (modus !== 'flug') return;
  zuklappen(); flug.abbrechen(); welt.fokus = null; musik.stopp();
  Object.assign(karte, { x: 0, y: mitteY(), s: passend(), vx: 0, vy: 0 });
  fall = new Fall(karte, { p: [...kam.e], gier: kam.gier, nick: kam.nick, roll: kam.roll }, true, ruheFrage.matches ? 0.01 : 3.4);
  if (ruheFrage.matches) ueberblenden(() => setzeModus('steigen')); else setzeModus('steigen');
}
function setzeModus(m) {
  modus = m; document.body.dataset.modus = m; mischerAuf(false); ein.boost = false; regung(); takte.length = 0; stick(false);
  $('uebersicht').title = m === 'karte' ? 'Show everything' : 'Back to the map';
  hinweis(); wecken();
}

let hinweisT = 0;
function hinweis() {
  const h = $('hinweis'); clearTimeout(hinweisT);
  if (modus === 'flug') {
    h.textContent = selbst ? (grob ? 'Drifting from poem to poem · touch to take over' : 'Drifting from poem to poem · move the mouse to take over')
      : grob ? 'Hold & drag to fly · tap a poem or the origami' : 'Move to look around · hold to fly, pull up for a loop · right click loops · Space boost · T tricks · F refold';
    h.classList.add('da'); hinweisT = setTimeout(() => h.classList.remove('da'), 9000);
  } else if (modus === 'karte') {
    h.textContent = lesbar() ? (grob ? 'Tap a poem to read' : 'Click a poem to read') : grob ? 'Pinch to zoom · tap a region to enter' : 'Scroll to zoom · click a region to enter';
    h.classList.add('da');
  } else h.classList.remove('da');
}

// ---------- Lesen ----------
const blatt = $('blatt');
let vorher = null;
function oeffnen(g) {
  zuklappen(true); welt.fokus = g; welt.region = g.r;
  const auf = () => { if (welt.fokus === g) aufklappen(g); };
  // Im Flug liest man direkt auf der Karte im Raum, nur auf der flachen Karte öffnet sich ein Blatt.
  if (modus === 'flug') flug.zuGedicht(g, kam);
  else if (modus === 'karte') fahren(g.x, g.y, Math.max(1.2, Math.min(karte.s, 1.6)), 820, auf);
  wecken();
}
function aufklappen(g) {
  offen = g; const r = g.r, reihe = reihen.get(r.key), i = reihe.indexOf(g);
  blatt.style.setProperty('--akzent', r.accent); blatt.style.setProperty('--dunkel', r.stops[0]); blatt.style.setProperty('--mittel', r.stops[1]);
  $('b-kopf').textContent = r.name + (g.seq == null ? '' : ` · No. ${g.seq}`);
  $('b-titel').textContent = g.title; $('b-text').replaceChildren(...g.body.map((z) => { const p = document.createElement('p'); p.textContent = z; return p; }));
  $('b-ton').textContent = TON[g.tone][0]; $('b-punkt').style.background = TON[g.tone][1]; $('b-kern').textContent = g.essence;
  $('zurueck').disabled = i <= 0; $('weiter').disabled = i >= reihe.length - 1; $('stelle').textContent = `${i + 1} / ${reihe.length}`;
  if (!vorher) vorher = document.activeElement;
  $('lesen').hidden = false; $('rolle').scrollTop = 0; requestAnimationFrame(() => $('lesen').classList.add('da'));
  $('rolle').focus({ preventScroll: true }); wecken();
}
function zuklappen(weiter) {
  if (offen) { offen = null; $('lesen').classList.remove('da'); setTimeout(() => { if (!offen) $('lesen').hidden = true; }, 260); }
  if (!weiter) {
    if (welt?.fokus && modus === 'flug') { flug.abbrechen(); flug.v = kam.f.map((v) => v * -40); }
    if (welt) welt.fokus = null; vorher?.focus?.({ preventScroll: true }); vorher = null;
  }
  wecken();
}
// Zustand „vor einem Gedicht": Blätterknöpfe zeigen und den Text für Vorleseprogramme bereitstellen.
let davor = null;
function davorZeigen() {
  const g = modus === 'flug' ? welt.fokus : null; if (g === davor) return; davor = g;
  document.body.classList.toggle('davor', !!g); if (!g) { $('vorlesen').textContent = ''; return; }
  const r = reihen.get(g.r.key), i = r.indexOf(g);
  $('vor').disabled = i <= 0; $('nach').disabled = i >= r.length - 1; $('vorlesen').textContent = [g.title, ...g.body].join('\n');
}
function blaettern(d) { const g = offen || welt.fokus; if (!g) return; const r = reihen.get(g.r.key), n = r[r.indexOf(g) + d]; if (n) oeffnen(n); }
$('zurueck').onclick = () => blaettern(-1); $('weiter').onclick = () => blaettern(1); $('schliessen').onclick = () => zuklappen();
$('vor').onclick = () => blaettern(-1); $('nach').onclick = () => blaettern(1);
$('lesen').addEventListener('pointerdown', (e) => { if (e.target === $('lesen')) zuklappen(); });
let wisch = null;
blatt.addEventListener('touchstart', (e) => { wisch = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
blatt.addEventListener('touchend', (e) => { if (!wisch) return; const t = e.changedTouches[0], dx = t.clientX - wisch[0], dy = t.clientY - wisch[1]; wisch = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8) blaettern(dx < 0 ? 1 : -1); });

// ---------- Treffen ----------
function treffen(x, y) {
  if (modus === 'karte' && !lesbar()) return null;
  const d = kam.strahl(x, y), E = kam.e; const reihe = welt.reihe || [];
  for (let i = reihe.length - 1; i >= 0; i--) {
    const g = reihe[i]; if (g.sicht < 0.25 || g.px < 26) continue;
    const a = g.rx, b = g.ry, n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const nenner = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (Math.abs(nenner) < 1e-4) continue;
    const t = ((g.P[0] - E[0]) * n[0] + (g.P[1] - E[1]) * n[1] + (g.P[2] - E[2]) * n[2]) / nenner; if (t < 0) continue;
    const q = d.map((v, j) => E[j] + v * t - g.P[j]), lx = Math.abs(q[0] * a[0] + q[1] * a[1] + q[2] * a[2]) / g.e, ly = Math.abs(q[0] * b[0] + q[1] * b[1] + q[2] * b[2]) / g.e;
    if (lx < g.w / 2 + 6 && ly < g.h / 2 + 6) return g;
  }
  let best = null, w = grob ? 26 : 16;
  for (const g of reihe) { const q = Math.hypot(g.sx - x, g.sy - y); if (q < w && g.px < 60) { w = q; best = g; } }
  return best;
}
const trefferRegion = (x, y) => regionen.find((r) => r.sicht > 0.2 && Math.abs(r.sx - x) < r.sw && Math.abs(r.sy - y) < Math.max(r.sh, 22));

function tippen(x, y) {
  if (modus === 'flug') {
    if (amPapier(x, y, 0.62)) return flug.falten();
    const g = treffen(x, y); if (g) { if (g !== welt.fokus) oeffnen(g); return; }
    if (welt.fokus) return zuklappen();
    const r = trefferRegion(x, y); if (r) { welt.fokus = null; flug.zuRegion(r); }
    return;
  }
  if (modus !== 'karte') return;
  const g = treffen(x, y); if (g) return oeffnen(g);
  const r = regionBei(x, y);
  if (!lesbar() && r) {
    const [wx, wy] = aufKarte(x, y), s = regionMass(r);
    if (karte.s < s * 0.85) fahren(r.x, r.y, s); else fahren(wx, wy, 0.46);
  }
}
function regionBei(x, y) { const [wx, wy] = aufKarte(x, y), r = naechste(wx, wy); return Math.hypot(r.x - wx, r.y - wy) < r.r + 300 ? r : null; }
function zurRegion(r) {
  zuklappen(); welt.region = r;
  if (modus === 'flug') flug.zuRegion(r); else if (modus === 'karte') fahren(r.x, r.y, regionMass(r));
}

// ---------- Eingaben ----------
const finger = new Map(); let weg = 0, ab = 0, kneif = 0, haltT = 0;
function stick(an, x = 0, y = 0) { const s = $('stick'); s.classList.toggle('da', an); if (an) { s.style.left = x + 'px'; s.style.top = y + 'px'; } else { ein.x = ein.y = 0; ein.halten = ein.maus = false; } }

leinwand.addEventListener('pointerdown', (e) => {
  if (e.button > 0) return;
  regung(); if (modus !== 'karte') klang.wecken();
  document.activeElement?.blur?.(); listeZu(); $('regionen').hidden = true; $('region').setAttribute('aria-expanded', 'false');
  leinwand.setPointerCapture(e.pointerId);
  finger.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), maus: e.pointerType !== 'touch' });
  if (finger.size === 1) { weg = 0; ab = performance.now(); karte.vx = karte.vy = 0; if (modus === 'karte') karte.fahrt = null; else if (modus === 'flug' && (!welt.fokus || (e.pointerType !== 'touch' && treffen(e.clientX, e.clientY) !== welt.fokus))) { haltT = setTimeout(() => losfliegen(), e.pointerType === 'touch' ? 190 : 240); if (e.pointerType !== 'touch') zeiger.classList.add('laedt'); } }
  else { weg = 99; stick(false); clearTimeout(haltT); const [a, b] = [...finger.values()]; kneif = Math.hypot(a.x - b.x, a.y - b.y); }
  wecken();
});
function losfliegen() {
  const f = [...finger.values()][0]; if (!f || finger.size !== 1 || modus !== 'flug') return;
  if (welt.fokus) { welt.fokus = null; } flug.abbrechen(); ein.halten = true; ein.maus = f.maus; if (!f.maus) stick(true, f.x0, f.y0);
}
addEventListener('pointermove', (e) => {
  zeigerSetzen(e);
  // Mit dem Zeiger lässt sich das Papier anstupsen.
  if (modus === 'flug' && e.pointerType !== 'touch' && !finger.size && !ruheFrage.matches && amPapier(e.clientX, e.clientY, 0.8)) flug.stups(Math.max(-30, Math.min(30, e.clientX - maus.x)), Math.max(-30, Math.min(30, e.clientY - maus.y)));
  // Schon eine kleine Mausbewegung beendet die Rundreise.
  if (e.pointerType !== 'touch' && Math.hypot(e.clientX - maus.x, e.clientY - maus.y) > 1) { maus.seit = 0; stillSeit = 0; if (selbst) regung(); }
  maus.da = e.pointerType !== 'touch' && e.target === leinwand; maus.x = e.clientX; maus.y = e.clientY;
  const f = finger.get(e.pointerId);
  if (!f) { if (e.pointerType !== 'touch') wecken(); return; }
  const dx = e.clientX - f.x, dy = e.clientY - f.y, jetzt = performance.now(), dt = Math.max(4, jetzt - f.t); f.x = e.clientX; f.y = e.clientY; f.t = jetzt;
  if (finger.size === 2) {
    const [a, b] = [...finger.values()], q = Math.hypot(a.x - b.x, a.y - b.y), k = q / (kneif || q); kneif = q;
    if (modus === 'karte') { karte.x -= dx / 2 / karte.s; karte.y += dy / 2 / karte.s; zoomen((a.x + b.x) / 2, (a.y + b.y) / 2, k); }
    else if (modus === 'flug') { flug.abbrechen(); welt.fokus = null; ein.stoss += Math.log(k) * 1500; flug.wenden(dx * 0.0021, Math.abs(flug.nick) < 1.2 || flug.nick * dy < 0 ? dy * 0.0021 : 0); }
    return;
  }
  weg = Math.max(weg, Math.hypot(e.clientX - f.x0, e.clientY - f.y0));
  if (modus === 'karte' && weg > 5) {
    karte.x -= dx / karte.s; karte.y += dy / karte.s; const g = Math.min(1, dt / 60);
    karte.vx = mische(karte.vx, (-dx / karte.s / dt) * 1000, g); karte.vy = mische(karte.vy, (dy / karte.s / dt) * 1000, g); grenzen();
  } else if (modus === 'flug') {
    // Lange Gedichte: senkrecht ziehen schiebt den Text, quer ziehen fliegt weiter.
    if (!ein.halten && !f.schiebt && weg > 9 && welt.fokus && flug.auto?.ueber && Math.abs(e.clientY - f.y0) > Math.abs(e.clientX - f.x0)) f.schiebt = true;
    if (f.schiebt) flug.schieben(-dy);
    else if (!ein.halten && weg > 9) { clearTimeout(haltT); losfliegen(); }
    if (ein.halten && !ein.maus) {
      const r = Math.min(150, Math.min(kam.B, kam.H) * 0.28), qx = (e.clientX - f.x0) / r, qy = (f.y0 - e.clientY) / r, q = Math.max(1, Math.hypot(qx, qy));
      const kurve = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.06) ** 1.35; ein.x = kurve(qx / q); ein.y = kurve(qy / q);
      $('knopf').style.transform = `translate(${(qx / q) * 34}px, ${(-qy / q) * 34}px)`;
    }
  }
  wecken();
});
function los(e) {
  if (!finger.delete(e.pointerId)) return; clearTimeout(haltT); zeiger.classList.remove('laedt');
  if (!finger.size) {
    if (e.type === 'pointerup' && weg < 9 && performance.now() - ab < 350 && !ein.halten) tippen(e.clientX, e.clientY);
    if (performance.now() - ab > 60 && weg < 6) karte.vx = karte.vy = 0;
    stick(false); $('knopf').style.transform = '';
  }
  wecken();
}
addEventListener('pointerup', los); addEventListener('pointercancel', los);
document.addEventListener('mouseleave', () => { maus.da = false; zeigerZeigen(); wecken(); });
leinwand.addEventListener('wheel', (e) => {
  regung(); e.preventDefault(); const d = Math.max(-160, Math.min(160, e.deltaY * (e.deltaMode ? 30 : 1)));
  if (modus === 'karte') zoomen(e.clientX, e.clientY, Math.exp(-d * 0.0019));
  else if (modus === 'flug') { if (welt.fokus && flug.schieben(d)) return; if (flug.auto) { flug.abbrechen(); welt.fokus = null; } ein.stoss -= d * 3; }
}, { passive: false });
leinwand.addEventListener('contextmenu', (e) => e.preventDefault());
// Rechte Maustaste: Looping, auch während man mit der linken fliegt. Gehalten geht es immer weiter.
leinwand.addEventListener('mousedown', (e) => { if (e.button !== 2 || modus !== 'flug') return; regung(); klang.wecken(); trickTaste = 'maus'; flug.trick('looping'); wecken(); });
addEventListener('mouseup', (e) => { if (e.button === 2 && trickTaste === 'maus') trickTaste = ''; });

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('mischer').hidden) { mischerAuf(false); $('ton').focus(); } else if (offen || welt?.fokus) zuklappen(); else if (!$('regionen').hidden) $('regionen').hidden = true; else if (modus === 'flug' && e.target.tagName !== 'INPUT') auftauchen(); listeZu(); return; }
  if ((e.target.tagName === 'INPUT' && !(e.target.type === 'range' && e.key.toLowerCase() === 'm')) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (offen) { if (e.key === 'ArrowLeft') blaettern(-1); else if (e.key === 'ArrowRight') blaettern(1); return; }
  const t = e.key.toLowerCase();
  if ((modus === 'flug' || modus === 'fall') && !e.repeat && t === 'm') { musikSchalten(); return; }
  if (modus === 'flug' && !e.repeat && t === 'f') { regung(); flug.falten(); return; }
  if (modus === 'flug' && !e.repeat && (t === 'l' || t === 'r' || t === 't')) { regung(); trickTaste = t; if (t === 't') trickMachen(); else flug.trick(t === 'l' ? 'looping' : 'rolle', tasten.has('a') || tasten.has('arrowleft') ? -1 : undefined); return; }
  if (modus === 'flug' && welt.fokus && t.startsWith('arrow')) {
    e.preventDefault(); if (t === 'arrowleft') blaettern(-1); else if (t === 'arrowright') blaettern(1); else flug.schieben(t === 'arrowdown' ? 60 : -60); return;
  }
  if (!/^(w|a|s|d|q|e|arrow(up|down|left|right)|shift| )$/.test(t) || (t === ' ' && (modus !== 'flug' || e.target.tagName === 'BUTTON'))) return;
  if (t.startsWith('arrow') || t === ' ') e.preventDefault();
  regung(); if (modus === 'flug' && !e.repeat && (t === ' ' || t === 'shift')) flug.schub1(0.5);
  tasten.add(t); if (modus === 'flug' && t !== 'shift') { flug.abbrechen(); welt.fokus = null; } wecken();
});
addEventListener('keyup', (e) => { tasten.delete(e.key.toLowerCase()); if (e.key.toLowerCase() === trickTaste) trickTaste = ''; });
addEventListener('blur', () => { tasten.clear(); trickTaste = ''; trickHalten = false; finger.clear(); stick(false); });
function tastenLesen(dt) {
  const h = (...t) => (t.some((x) => tasten.has(x)) ? 1 : 0);
  if (modus === 'karte') {
    const x = h('d', 'arrowright') - h('a', 'arrowleft'), y = h('w', 'arrowup') - h('s', 'arrowdown'), z = h('e') - h('q'); if (!x && !y && !z) return false;
    karte.fahrt = null; karte.x += (x * 700 * dt) / karte.s; karte.y += (y * 700 * dt) / karte.s; if (z) zoomen(kam.B / 2, kam.H / 2, Math.exp(z * dt * 1.6)); grenzen(); return true;
  }
  const x = h('d', 'arrowright') - h('a', 'arrowleft'), y = h('arrowup', 'e') - h('arrowdown', 'q');
  mausblick(dt, x * 0.75, y * 0.75);
  ein.schub = ein.halten ? 1 : h('w') - h('s') * 0.7; ein.boost = knopfBoost || tasten.has('shift') || tasten.has(' ');
  return true;
}

// Die Maus gibt die Blickrichtung vor: Mitte = geradeaus, zum Rand hin dreht man sich ganz herum.
// Mit gedrückter linker Taste fliegt man dem Cursor hinterher.
function mausblick(dt, x, y) {
  const nx = Math.max(-1, Math.min(1, (maus.x / kam.B) * 2 - 1)), ny = Math.max(-1, Math.min(1, (maus.y / kam.H) * 2 - 1)), q = ein.halten && ein.maus;
  maus.seit += dt; ein.richt = null;
  if (maus.da || q) ein.blick = [-nx * 0.62, -ny * 0.42];
  if (q) {
    const k = (v) => Math.sign(v) * Math.min(1, Math.max(0, Math.abs(v) - 0.05) * 1.25) ** 1.3, d = kam.strahl(maus.x, maus.y), L = Math.hypot(...d);
    ein.x = k(nx); ein.y = -k(ny); ein.zeige = [nx, -ny]; ein.richt = d.map((v) => v / L);
  } else if (!ein.halten) {
    const rand = (v) => (maus.da && maus.seit < 6 && !flug.auto ? Math.sign(v) * glatt(0.74, 1, Math.abs(v)) * 0.85 : 0);
    ein.x = x || rand(nx); ein.y = y || -rand(ny) * 0.6;
  }
}

// ---------- Mauszeiger ----------
// Er zeigt, was die Maus gerade tut: schauen, drehen, fliegen, lesen, neu falten, Text schieben.
const zeiger = $('zeiger'), pfeil = Object.fromEntries(['r', 'l', 'u', 'o'].map((n) => [n, document.querySelector('#zeiger .' + n)])),  WORT = { frei: 'hold to fly', fliegen: 'release to stop', lesen: 'read', falten: 'refold', schieben: 'scroll' }, gesehen = {};
pfeil.w = document.querySelector('#zeiger .dreh');
let zArt = '';
// Nur schreiben, was sich sichtbar ändert: Jede Änderung kostet den Browser Zeit.
const alt = {}; function stil(was, wert, tun) { if (alt[was] !== wert) { alt[was] = wert; tun(wert); } }
const amPapier = (x, y, k = 1) => modus === 'flug' && (flug.lebendig || flug.ruheT > 0.3) && flug.da >= 1 && Math.hypot(x - flug.sx, y - flug.sy) < flug.sr * k && (!welt.fokus || treffen(x, y) !== welt.fokus);
function zeigerSetzen(e) { if (e.pointerType !== 'touch') zeiger.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; }
function zeigerZeigen() {
  const an = modus === 'flug' && (maus.da || (ein.halten && ein.maus)), nx = (maus.x / kam.B) * 2 - 1, ny = (maus.y / kam.H) * 2 - 1;
  stil('an', an, (v) => { zeiger.classList.toggle('da', v); document.body.classList.toggle('eigen', v); });
  const fd = $('faden'); if (!an) { stil('fd', 0, (v) => { fd.style.opacity = v; }); return; }
  const art = ein.halten ? 'fliegen' : amPapier(maus.x, maus.y, 0.62) ? 'falten' : welt.zeiger && welt.zeiger !== welt.fokus ? 'lesen' : welt.fokus && welt.zeiger === welt.fokus && flug.auto?.ueber ? 'schieben' : 'frei';
  if (art !== zArt) { zArt = art; zeiger.dataset.art = art; gesehen[art] = (gesehen[art] || 0) + 1; $('z-wort').textContent = gesehen[art] <= (art === 'frei' ? 6 : 4) ? WORT[art] : ''; }
  stil('links', maus.x > kam.B - 150, (v) => zeiger.classList.toggle('links', v)); stil('stumm', !!welt.fokus && art === 'frei', (v) => { $('z-wort').hidden = v; });
  // Pfeile am Ring: In diese Richtung dreht sich der Blick weiter.
  const dreht = art === 'frei' && !flug.auto, p = (v) => (dreht ? glatt(0.55, 0.95, v) : 0);
  for (const [n, v] of [['r', nx], ['l', -nx], ['u', ny], ['o', -ny]]) stil(n, Math.round(p(v) * 10) / 10, (q) => { pfeil[n].style.opacity = q; });
  // Beim Fliegen zeigt der Pfeil weg vom Papier, ein Faden verbindet beide.
  const dx = maus.x - flug.sx, dy = maus.y - flug.sy, L = Math.hypot(dx, dy), w = Math.atan2(dy, dx); if (art === 'fliegen') stil('w', Math.round(w * 30) / 30, (v) => { pfeil.w.style.transform = `rotate(${v}rad)`; });
  const ab = flug.sr + 8, lang = L - ab - 24, da = art === 'fliegen' && lang > 10; stil('fd', da ? 1 : 0, (v) => { fd.style.opacity = v; });
  if (da) fd.style.transform = `translate(${flug.sx + Math.cos(w) * ab}px, ${flug.sy + Math.sin(w) * ab}px) rotate(${w}rad) scaleX(${lang / 200})`;
}

// ---------- Boost, Tricks, Ton ----------
let knopfBoost = false;
const bk = $('boost');
const loesen = () => { if (flug.auto) { flug.abbrechen(); welt.fokus = null; } };
bk.addEventListener('pointerdown', (e) => { e.preventDefault(); bk.setPointerCapture(e.pointerId); regung(); klang.wecken(); loesen(); knopfBoost = true; flug.schub1(1.1); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) bk.addEventListener(n, () => { knopfBoost = false; });
bk.addEventListener('click', (e) => { if (!e.detail) { regung(); loesen(); flug.schub1(1.1); } }); // Tastatur
bk.addEventListener('contextmenu', (e) => e.preventDefault());
// Tricks lassen sich beliebig oft hintereinander drücken; gehalten laufen sie einfach weiter.
let trickTaste = '', trickHalten = false;
const trickMachen = () => flug.trick();
const tk = $('trick');
tk.addEventListener('pointerdown', (e) => { e.preventDefault(); tk.setPointerCapture(e.pointerId); regung(); klang.wecken(); trickHalten = true; trickMachen(); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) tk.addEventListener(n, () => { trickHalten = false; });
tk.addEventListener('click', (e) => { if (!e.detail) { regung(); trickMachen(); } }); // Tastatur
tk.addEventListener('contextmenu', (e) => e.preventDefault());
function trickWeiter() {
  const k = flug.kunst; if (!k || flug.reihe.length || k.n - k.t > 0.3 || !(trickTaste || trickHalten)) return;
  if (trickTaste === 'l' || trickTaste === 'maus') flug.trick('looping'); else if (trickTaste === 'r') flug.trick('rolle', k.seite); else trickMachen();
}
// Zähler neben dem Papier, sobald es mehr als einer ist
let ketteT = 0;
function ketteZeigen() {
  const e = $('kette'), n = Math.max(flug.kette, flug.schleife); if (n > 1 || flug.schleife) { e.textContent = '×' + n; e.classList.add('da'); clearTimeout(ketteT); ketteT = setTimeout(() => e.classList.remove('da'), 1100); }
  if (e.classList.contains('da')) e.style.transform = `translate(${Math.min(kam.B - 60, flug.sx + flug.sr)}px, ${flug.sy - flug.sr}px)`;
}
// Mischer: Musik und Geräusche getrennt regeln. Ganz links ist aus, ein Tipp auf das Symbol schaltet stumm und wieder an.
const REGLER = [['musik', musik, () => musik.stellung], ['effekte', klang, () => klang.laut]];
function mischerZeigen() {
  for (const [n, q, laut] of REGLER) {
    const v = q.an ? Math.round(laut() * 100) : 0, r = $(n + '-regler'), k = $(n); r.value = v; r.style.setProperty('--w', v + '%'); r.setAttribute('aria-valuetext', v ? v + ' percent' : 'off');
    $(n + '-wert').textContent = v || 'off'; k.setAttribute('aria-pressed', String(q.an));
  }
  $('ton').setAttribute('aria-pressed', String(musik.an || klang.an));
}
function mischerAuf(auf) { $('mischer').hidden = !auf; $('ton').setAttribute('aria-expanded', String(auf)); }
function musikSchalten() {
  musik.schalten(!musik.an); mischerZeigen(); if (modus !== 'flug' || !$('mischer').hidden) return;
  const h = $('hinweis'); clearTimeout(hinweisT); h.textContent = musik.an ? '“The Spaces Between” by Scott Buckley' : 'Music off'; h.classList.add('da'); hinweisT = setTimeout(() => h.classList.remove('da'), 4000);
}
$('ton').onclick = () => { klang.wecken(); mischerAuf($('mischer').hidden); };
$('musik').onclick = musikSchalten;
$('effekte').onclick = () => { klang.schalten(!klang.an); mischerZeigen(); };
for (const [n, q] of REGLER) $(n + '-regler').oninput = (e) => { regung(); q.lautstaerke(e.target.value / 100); mischerZeigen(); };
$('effekte-regler').onchange = () => klang.karte(0, 1); // Hörprobe beim Loslassen
addEventListener('pointerdown', (e) => { if (!$('mischer').hidden && !e.target.closest('#mischer, #ton')) mischerAuf(false); }, true);
mischerZeigen();
flug.beiFalten = () => klang.falten();
flug.beiTrick = (n) => klang.trick(n);
flug.beiBoost = () => { klang.boost(); if (grob && !ruheFrage.matches) try { navigator.vibrate?.(18); } catch { /* egal */ } };

// ---------- Rundreise ----------
// Wer 30 Sekunden nichts tut, wird von Gedicht zu Gedicht geflogen. Vor jedem bleibt man so lange, wie das Lesen dauert.
let selbst = false, stillSeit = 0, tour = null, besucht = [];
const leseZeit = (g) => Math.max(8, Math.min(90, 4 + g.body.join(' ').split(/\s+/).length / 2.6));
// Die Karte, die man gerade ansieht: die angesteuerte oder die nächste offene im Bild
function karteVor() {
  if (welt.fokus) return flug.auto?.steht ? welt.fokus : null;
  let best = null; for (const g of welt.reihe || []) if (g.auf > 0.85 && g.entf < (best?.entf ?? 1000) && Math.abs(g.sx / kam.B - 0.5) < 0.32 && Math.abs(g.sy / kam.H - 0.5) < 0.32) best = g;
  return best;
}
flug.karteVor = karteVor;
function regung() { stillSeit = 0; if (selbst) { selbst = flug.gemach = false; tour = null; hinweis(); } }
function rundreise(dt) {
  if (modus !== 'flug' || offen || finger.size || tasten.size || knopfBoost || ruheFrage.matches || document.activeElement === feld || !$('regionen').hidden || !$('mischer').hidden) { stillSeit = 0; return; }
  if (!selbst) {
    if (flug.auto && !flug.auto.steht) return;
    stillSeit += dt; if (stillSeit < 30) return;
    const g = karteVor(); if (g && stillSeit < leseZeit(g) + 12) return; // wer noch liest, wird nicht weggezogen
    selbst = flug.gemach = true; besucht = g ? [g] : []; tour = null; hinweis();
  }
  if (!tour) { const g = naechstesZiel(); tour = { g, t: 0, dauer: leseZeit(g) }; besucht.push(g); if (besucht.length > 60) besucht.splice(0, 30); oeffnen(g); return; }
  const a = flug.auto; if (a?.g !== tour.g) { tour = null; return; }
  if (!a.steht) return;
  tour.t += dt; if (a.ueber) a.roll = a.ueber * glatt(0.12, 0.88, tour.t / tour.dauer); // lange Gedichte laufen mit
  if (tour.t > tour.dauer && !flug.kunst) tour = null;
}
function naechstesZiel() {
  const heim = welt.region || regionen[0], weiter = besucht.length > 1 && besucht.length % 5 === 0, p = flug.p, f = kam.f; let best = null, wert = 1e12;
  for (const g of gedichte) {
    if (besucht.includes(g) || (weiter && g.r === heim)) continue;
    const d = [g.X - p[0], g.Y - p[1], g.Z - p[2]], L = Math.hypot(...d) || 1, w = L * (1 + 0.8 * (1 - (d[0] * f[0] + d[1] * f[1] + d[2] * f[2]) / L)) * (1 + Math.random() * 0.5);
    if (w < wert) { wert = w; best = g; }
  }
  return best;
}

// ---------- Suche und Regionen ----------
const feld = $('suche'), liste = $('treffer');
const listeZu = () => { liste.hidden = true; feld.setAttribute('aria-expanded', 'false'); };
const knopfzeile = (r, titel, zusatz, tun) => {
  const li = document.createElement('li'), b = document.createElement('button'), p = document.createElement('i'), t = document.createElement('span'), z = document.createElement('small');
  p.style.background = r.accent; t.textContent = titel; z.textContent = zusatz; b.append(p, t, z); b.onclick = tun; li.append(b); return li;
};
feld.addEventListener('input', () => {
  const q = feld.value.trim().toLowerCase(); if (q.length < 2) return listeZu();
  const alle = gedichte.map((g) => [g, g.title.toLowerCase().includes(q) ? 0 : (g.essence + ' ' + g.body.join(' ')).toLowerCase().includes(q) ? 1 : 2]).filter((a) => a[1] < 2).sort((a, b) => a[1] - b[1]).slice(0, 8);
  liste.replaceChildren(...alle.map(([g]) => knopfzeile(g.r, g.title, g.r.name, () => { feld.value = ''; listeZu(); if (modus === 'karte' || modus === 'flug') oeffnen(g); })));
  if (!alle.length) { const li = document.createElement('li'); li.className = 'leer'; li.textContent = 'No poem found'; liste.append(li); }
  liste.hidden = false; feld.setAttribute('aria-expanded', 'true');
});
feld.addEventListener('keydown', (e) => { if (e.key === 'Enter') liste.querySelector('button')?.click(); if (e.key === 'ArrowDown') { e.preventDefault(); liste.querySelector('button')?.focus(); } });
$('region').onclick = () => { const l = $('regionen'); l.hidden = !l.hidden; $('region').setAttribute('aria-expanded', String(!l.hidden)); };
$('regionen').append(...regionen.map((r) => knopfzeile(r, r.name, String(r.count), () => { $('regionen').hidden = true; $('region').setAttribute('aria-expanded', 'false'); zurRegion(r); })));
{ const q = document.createElement('li'); q.className = 'quelle'; q.innerHTML = 'Music: <a href="https://www.scottbuckley.com.au/library/the-spaces-between/" target="_blank" rel="noopener">The Spaces Between</a> by Scott Buckley, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, shortened'; $('regionen').append(q); }
$('uebersicht').onclick = auftauchen; $('fallen').onclick = hineinfallen;

// Was gern fliegt, je nach Region
const FIGUR = { innenschau: 'kranich', liebe: 'kranich', alltag: 'gleiter', tiere: 'moewe', dichten: 'kranich', positives: 'drachen', kinder: 'drachen', welt: 'rochen', musik: 'moewe', glaube: 'rochen' };
let gezeigt = null;
function regionZeigen(r) {
  if (r === gezeigt) return; gezeigt = r; flug.heim = FIGUR[r.key] || 'kranich'; $('r-name').textContent = r.name; document.documentElement.style.setProperty('--akzent', r.accent);
}

// ---------- Durchgang ----------
let laeuft = false, letzter = 0, nahWar = null, halb = false;
function wecken() { if (!laeuft && welt) { laeuft = true; letzter = 0; requestAnimationFrame(durchgang); } }

function durchgang(jetzt) {
  if (document.hidden || verloren) { laeuft = false; return; }
  // Beim Lesen auf dem Handy reicht das halbe Tempo, das schont den Akku. Zur Musik wird getanzt, das soll flüssig bleiben.
  if (flug.auto?.steht && grob && !musik.k && modus === 'flug' && !finger.size && lesen > 0.98 && (halb = !halb)) { requestAnimationFrame(durchgang); return; }
  const roh = letzter ? jetzt - letzter : 16.7; letzter = jetzt;
  if (!offen && !flug.auto?.steht) takten(roh);
  const dt = Math.min(0.05, roh / 1000), ruhig = ruheFrage.matches; let lebt = modus !== 'karte';
  zeit += modus === 'karte' ? 0 : dt;
  musik.schritt(dt, ruhig, lesen); if (musik.pegel > 0.01) lebt = true;
  rundreise(dt); if (tastenLesen(dt)) lebt = true;

  const amText = modus === 'flug' && welt.fokus && flug.auto?.g && flug.auto.t > 0.7;
  const zl = offen || amText ? 1 : 0; if (Math.abs(zl - lesen) > 0.004) { lesen += (zl - lesen) * (1 - Math.exp(-dt * 7)); lebt = true; } else lesen = zl;
  if (modus === 'karte') {
    if (karteSchritt(dt)) lebt = true; tiefe = 0; kam.flach(karte.x, karte.y, karte.s); welt.mitte = [karte.x, karte.y];
    const [x, y] = maus.da && !offen ? aufKarte(maus.x, maus.y) : [karte.x, karte.y]; if (!welt.fokus) welt.region = naechste(x, y);
    const nah = lesbar(); if (nah !== nahWar) { nahWar = nah; hinweis(); }
  } else {
    welt.mitte = null;
    if (modus === 'flug') {
      tiefe = 1; flug.schritt(dt, ein, kam, zeit, ruhig);
      if (!welt.fokus) welt.region = regionen.reduce((a, b) => (abst(b) < abst(a) ? b : a));
    } else {
      tiefe = fall.schritt(dt, kam);
      if (fall.t >= 1) { const hoch = fall.hoch; fall = null; tiefe = hoch ? 0 : 1; setzeModus(hoch ? 'karte' : 'flug'); if (hoch) kam.flach(karte.x, karte.y, karte.s); }
    }
  }
  regionZeigen(welt.region || regionen[0]);
  welt.zeiger = maus.da && !finger.size && !offen && (modus === 'flug' || modus === 'karte') ? treffen(maus.x, maus.y) : null;
  leinwand.style.cursor = welt.zeiger || (maus.da && !finger.size && modus === 'karte' && !lesbar() && regionBei(maus.x, maus.y)) ? 'pointer' : '';
  welt.wind = modus === 'flug' && !ruhig ? glatt(160, 1100, flug.tempo()) : 0;
  welt.lesen = lesen; welt.fokusN = modus === 'flug' && flug.auto?.g === welt.fokus ? flug.auto?.n : null;
  davorZeigen();
  if (welt.rechnen(dt, kam, tiefe, zeit, ruhig)) lebt = true;
  const fz = modus === 'flug' || (modus === 'fall' && fall?.t > 0.14); // er stürzt fast den ganzen Weg mit
  if (fz) flug.flieger(dt, kam, zeit, ruhig, lesen, ein, modus === 'fall' ? fall.t : null);
  if (modus === 'fall' && !ruhig && fall.t > 0.58 && !fall.gedreht) fall.gedreht = flug.trick('schraube');
  for (const g of welt.geklappt.splice(0)) klang.karte((g.sx / kam.B) * 2 - 1, 0.5 + 0.5 * glatt(2400, 600, g.entf));
  trickWeiter(); if (modus === 'flug') ketteZeigen(); zeigerZeigen();
  klang.folgen({ tiefe, tempo: modus === 'flug' ? flug.tempo() : 900 * Math.sin(Math.PI * tiefe), boost: flug.boost, lesen, kurve: modus === 'flug' ? -flug.wg : 0 });
  malen(fz);
  if (lebt) requestAnimationFrame(durchgang); else laeuft = false;
}
const abst = (r) => Math.hypot(r.X - kam.e[0] - kam.f[0] * 700, r.Y - kam.e[1] - kam.f[1] * 700, r.Z - kam.e[2] - kam.f[2] * 700) / r.R;

const spurDaten = new Float32Array((SPUR + 2) * 8);
function spurMalen() {
  const f = (welt.region || regionen[0]).a, rund = flug.kunst?.name === 'runde';
  const hell = rund ? 0.5 : Math.min(1, 0.55 * Math.min(1, flug.tempo() / 260) + (flug.kunst ? 0.35 : 0) + flug.boost * 0.5 + musik.k * (0.12 + 0.3 * musik.laut)) * (1 - lesen);
  if (hell > 0.01) for (const s of flug.spuren) bild.spur(spurDaten, band(s, kam, 0.07 + flug.boost * 0.13 + (flug.kunst && !rund ? 0.05 : 0), spurDaten), kam.m, [...f, hell]);
}
const fliegerMalen = () => bild.papierSetzen();

function malen(fz) {
  const w = welt, b = bild;
  b.wolkenMalen(0, w.dW[0], w.nW[0], kam, w.grund);
  const vorn = w.nW[1] > 0; if (vorn) b.wolkenMalen(1, w.dW[1], w.nW[1], kam, null);
  if (fz) b.papierMalen(kam.mp, flug.matrix, [...(w.region || regionen[0]).a, 1], flug.papier, RADIUS * G);
  b.beginn();
  b.punkte(w.sterne, w.sterne.length / 8, kam.ms);
  b.decke(0);
  b.schilder(w.dN, w.nN, kam.m, w.namen);
  b.punkte(w.dP, w.nP, kam.m);
  if (tiefe > 0.8) b.schilder(w.dO, w.worteRechnen(kam, glatt(0.8, 1, tiefe) * (1 - lesen), zeit), kam.m, w.woerter);
  // Beim Lesen schwebt der Flieger hinter der Karte, damit er keinen Text verdeckt.
  const spurHinten = lesen > 0.5 || flug.kunst?.name === 'runde';
  if (fz && spurHinten) spurMalen(); if (fz && flug.hinten) fliegerMalen();
  b.kartenMalen(w.dK, w.nK, kam, w.farben, w.titel);
  const staub = glatt(0.5, 1, tiefe) * (1 - lesen * 0.7);
  if (staub > 0) {
    const n = w.staubRechnen(kam.e, staub, ruheFrage.matches), schnell = modus === 'flug' && !ruheFrage.matches ? glatt(500, 1500, flug.tempo()) : 0;
    b.punkte(w.staub, n, kam.m, kam.skala);
    if (schnell > 0) b.spur(w.striche, w.strichRechnen(n, flug.v.map((v) => v * 0.05), schnell), kam.m, [0.8, 0.85, 1, 0.75], true);
  }
  if (fz && !spurHinten) spurMalen(); if (fz && !flug.hinten) fliegerMalen();
  if (vorn) b.decke(1);
}

// ---------- Start ----------
let verloren = false;
leinwand.addEventListener('webglcontextlost', (e) => { e.preventDefault(); verloren = true; });
leinwand.addEventListener('webglcontextrestored', () => { bild.bauen(); welt.hochladen(); bild.groesse(kam.B, kam.H, schaerfe); verloren = false; wecken(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { klang.schlafen(); musik.schlafen(); } else { if (modus !== 'karte') { klang.wecken(); musik.weiter(); } wecken(); } });
addEventListener('resize', () => messen());

function einfacheListe() {
  document.body.dataset.modus = 'liste'; const m = $('liste');
  for (const r of regionen) {
    const d = document.createElement('section'), h = document.createElement('h2'); h.textContent = r.name; h.style.color = r.accent; d.append(h);
    for (const g of reihen.get(r.key)) { const e = document.createElement('details'), s = document.createElement('summary'), p = document.createElement('p'); s.textContent = g.title; p.textContent = g.body.join('\n'); e.append(s, p); d.append(e); }
    m.append(d);
  }
  m.hidden = false;
}

try {
  bild = new Bild(leinwand, sparsam, sparsam && !apfel);
  await schriftenLaden();
  kam.B = innerWidth; kam.H = innerHeight; karte.s = passend();
  welt = new Welt(bild, sparsam); welt.musik = musik;
  messen(); setzeModus('karte'); document.body.classList.add('fertig');
} catch (fehler) {
  console.warn('Ohne 3D-Grafik: einfache Liste.', fehler);
  einfacheListe();
}

// Nur für Messungen in der Konsole
window.galaxie = { klang, musik, warten: (s) => { stillSeit += s; }, flug, stand: () => ({ falt: flug.lebendig ? flug.fertig : 0, figur: flug.figur, kette: flug.kette, zeiger: zArt, tour: tour && { titel: tour.g.title, t: tour.t, dauer: tour.dauer, steht: !!flug.auto?.steht }, modus, tiefe, schaerfe, stufe: welt?.stufe, karte: { ...karte }, ort: [...kam.e], tempo: flug.tempo(), boost: flug.boost, trick: flug.kunst?.name || null, selbst, ton: klang.k?.state || null, region: welt?.region?.name, offeneKarten: gedichte.filter((g) => g.auf > 0.5).length }) };

// Geräusche schon holen, während man noch auf der Karte ist. Wer Daten spart, lädt sie erst beim Sturz.
if (klang.an && !navigator.connection?.saveData) setTimeout(() => klang.holen(), 2500);
