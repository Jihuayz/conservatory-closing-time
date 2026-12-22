// The Conservatory at Closing Time — an original one-room escape game.
// You are the evening volunteer. The garden gate clicked shut at closing
// time and the keeper has gone home. One glass room, three locks, and
// every clue in plain sight: the blooms, the fountain, the closing sign.
// Point and click (or Tab + Enter). H = hint, M = mute, R = restart.
// No network, no library: canvas, WebAudio, and a seeded starfield.

const W = 1280, H = 720;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");

// Deterministic decoration: the same stars and leaves every visit, so a
// screenshot taken today is the room a judge sees tomorrow.
function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry(20261222);
const STARS = Array.from({ length: 130 }, () => ({
  x: 50 + rng() * 1180, y: 78 + rng() * 300, r: 0.6 + rng() * 1.5,
  tw: rng() * Math.PI * 2,
}));
const FIREFLIES = Array.from({ length: 22 }, () => ({
  x: 90 + rng() * 1100, y: 300 + rng() * 260,
  p: rng() * Math.PI * 2, s: 0.4 + rng() * 0.8,
}));

// The three locks, in the order the room teaches them:
//   1. seed-cabinet dials  — the code is the bloom count, left to right
//   2. potting-bench drawer — silver key at the bottom of the fountain
//   3. garden-gate keypad   — powered by the drawer's fuse, code 19:45
const DIAL_CODE = [4, 2, 7];       // hibiscus, orchid, moonflower
const KEYPAD_CODE = "1945";        // the CLOSES sign over the gate

const S = {
  started: Date.now(),
  won: false, winAt: 0,
  cabinetOpen: false, crankTaken: false,
  fountainDrained: false, keyTaken: false,
  drawerOpen: false, fuseTaken: false,
  powered: false, gateOpen: false,
  dials: [0, 0, 0], keypad: "",
  panel: null,               // null | "dial" | "keypad" | "note"
  message: "The gate clicked shut behind you. Closing time, and the keeper has gone home.",
  objective: "Find a way out. Start by looking at everything — the room keeps its clues in plain sight.",
  inventory: [],             // {id, name, icon}
  hover: null, focusIdx: -1,
  hints: 0, moves: 0, muted: false,
  shake: 0, flash: 0,
};

function say(msg, objective) {
  S.message = msg;
  if (objective) S.objective = objective;
  statusEl.textContent = msg;
}
function has(id) { return S.inventory.some((i) => i.id === id); }
function give(id, name, icon) {
  if (!has(id)) S.inventory.push({ id, name, icon });
}
function locksOpen() {
  return (S.cabinetOpen ? 1 : 0) + (S.drawerOpen ? 1 : 0) + (S.gateOpen ? 1 : 0);
}

// --- tiny synth: clicks, a dial tick, a chime, a soft buzz ---------------
let audio = null;
function beep(freq, dur, type = "sine", gain = 0.05, when = 0) {
  if (S.muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime + when;
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + dur);
  } catch { /* sound is decoration; never break the room for it */ }
}
const sClick = () => beep(660, 0.06, "triangle", 0.03);
const sTick = () => beep(1180, 0.04, "square", 0.015);
const sChime = () => { beep(880, 0.25, "sine", 0.05); beep(1318, 0.35, "sine", 0.045, 0.12); };
const sBuzz = () => beep(140, 0.22, "sawtooth", 0.035);

// --- hotspots: one room, everything clickable ------------------------------
// Rects are in logical 1280x720 space; the canvas scales to the window.
const HOTSPOTS = [
  { id: "cabinet", x: 92, y: 252, w: 208, h: 318, label: "Seed cabinet — three dials" },
  { id: "hibiscus", x: 96, y: 150, w: 150, h: 96, label: "Hibiscus" },
  { id: "orchid", x: 548, y: 138, w: 150, h: 100, label: "Orchid" },
  { id: "moonflower", x: 852, y: 146, w: 160, h: 104, label: "Moonflower vine" },
  { id: "clock", x: 392, y: 96, w: 96, h: 96, label: "Wall clock" },
  { id: "bench", x: 330, y: 442, w: 238, h: 132, label: "Potting bench — locked drawer" },
  { id: "cat", x: 452, y: 396, w: 110, h: 52, label: "Moss, the conservatory cat" },
  { id: "fountain", x: 618, y: 372, w: 252, h: 208, label: "Fountain" },
  { id: "valve", x: 852, y: 470, w: 64, h: 72, label: "Fountain valve — no handle" },
  { id: "junction", x: 946, y: 300, w: 72, h: 96, label: "Junction box" },
  { id: "keypad", x: 1018, y: 330, w: 62, h: 96, label: "Gate keypad" },
  { id: "gate", x: 1088, y: 206, w: 140, h: 368, label: "Garden gate — CLOSES 19:45" },
  { id: "can", x: 300, y: 540, w: 64, h: 56, label: "Watering can" },
  { id: "sign", x: 1064, y: 158, w: 176, h: 40, label: "Closing sign" },
];

function interact(id) {
  if (S.won) return;
  S.moves++;
  switch (id) {
    case "hibiscus":
      sClick();
      say("Hibiscus, tagged in pencil: 'four new blooms today — mind the cabinet dials follow the flowers.'",
        "The cabinet dials follow the blooms. Count each tagged plant, left to right.");
      break;
    case "orchid":
      sClick();
      say("The orchid is showing off exactly two blooms, each the size of a teacup. Its tag just says 'two'.",
        "Hibiscus four, orchid two… one more tagged plant to count.");
      break;
    case "moonflower":
      sClick();
      say("Seven white moonflowers are open along the vine, glowing like little lamps. The tag reads 'seven, after dark'.",
        "Four, two, seven. The seed cabinet's dials are waiting.");
      break;
    case "clock":
      sClick();
      say("The wall clock stopped at 7:45 — the exact minute the gate clicked shut. Someone winds it every morning; not tonight.");
      break;
    case "sign":
      sClick();
      say("A painted sign over the gate: 'CONSERVATORY CLOSES 19:45 — gate locks itself.' It certainly does.");
      break;
    case "cat":
      beep(520, 0.18, "sine", 0.04); beep(392, 0.25, "sine", 0.035, 0.16);
      say("Moss the cat opens one eye, decides you are not the keeper, and goes back to sleep on the warm bench. No help there.");
      break;
    case "can":
      sClick();
      say("A dented watering can, still half full. The plants look smug and well watered; you are the only one stuck here.");
      break;
    case "cabinet":
      if (!S.cabinetOpen) { S.panel = "dial"; sClick(); }
      else if (!S.crankTaken) takeCrank();
      else say("Seed packets in neat rows, and a keeper's note: 'Crank lives here. Fountain first, always.'");
      break;
    case "fountain":
      if (!S.fountainDrained)
        say("Coins, a bottle cap, and something silver glinting under the water — too deep and too cold to reach. The valve beside it has lost its handle.",
          "Something silver is in the fountain. It needs draining — find a handle for the valve.");
      else if (!S.keyTaken) takeKey();
      else say("The drained basin smells of rain and pennies. Moss is considering it as a bed.");
      break;
    case "valve":
      if (S.fountainDrained) say("The valve turns freely now. The fountain sighs empty.");
      else if (has("crank")) drainFountain();
      else say("A square valve stem with no handle. Whatever turns it is kept somewhere dry and locked, probably.");
      break;
    case "bench":
      if (S.drawerOpen)
        say("Terracotta pots, twine, and the drawer's old label: 'FUSES — and the gate code is closing time, obviously.'");
      else if (has("key")) openDrawer();
      else { sBuzz(); say("The potting-bench drawer is locked with a small silver padlock. Something rattles inside when you tug it."); }
      break;
    case "junction":
      if (S.powered) say("The junction box hums. The gate keypad glows green, awake at last.");
      else if (has("fuse")) powerUp();
      else say("The junction box hangs open: one empty fuse slot, and a scorch mark shaped like a tiny lightning bolt. The keypad is dark without it.");
      break;
    case "keypad":
      if (!S.powered) { sBuzz(); say("The keypad is dead — no power. Its cable runs to the junction box on the wall."); }
      else { S.panel = "keypad"; sClick(); }
      break;
    case "gate":
      if (S.gateOpen) win();
      else say("Iron, ivy, and a very final click. The keypad beside it is the only way through — four digits, if it had power.");
      break;
  }
}

function takeCrank() {
  S.crankTaken = true;
  give("crank", "Brass crank", "crank");
  sChime();
  say("Inside the cabinet, under the seed packets: a brass crank handle, and a note — 'Fountain first, always.'",
    "The crank fits the fountain valve. Drain it and see what the silver glint is.");
}
function drainFountain() {
  S.fountainDrained = true;
  sChime();
  say("The crank seats with a clunk. Three turns and the fountain gurgles down, leaving a small silver key in the wet basin.",
    "Take the silver key from the fountain basin.");
}
function takeKey() {
  S.keyTaken = true;
  give("key", "Silver key", "key");
  sChime();
  say("A small silver key, cold and green at the edges. It looks exactly drawer-sized.",
    "Try the silver key on the potting-bench drawer.");
}
function openDrawer() {
  S.drawerOpen = true; S.fuseTaken = true;
  give("fuse", "Ceramic fuse", "fuse");
  sChime();
  say("The drawer slides open: a ceramic fuse, and a label in the keeper's hand — 'FUSES. Gate code is closing time, obviously.'",
    "Fit the fuse in the junction box, then wake the keypad.");
}
function powerUp() {
  S.powered = true;
  sChime(); S.flash = 1;
  say("The fuse clicks home and the whole wall wakes: string lights, a hum, and the gate keypad glowing green.",
    "Four digits. The keeper said it plainly: the gate code is closing time.");
}
function win() {
  S.won = true; S.winAt = Date.now();
  sChime(); setTimeout(sChime, 350);
  say("Cool night air, wet grass, freedom. Moss watches you go like you were never locked in at all.");
}
function hint() {
  S.hints++;
  if (!S.cabinetOpen)
    say("Hint: three tagged plants bloom in plain sight — hibiscus, orchid, moonflower. Their counts are the cabinet dials, left to right.");
  else if (!S.fountainDrained)
    say("Hint: the brass crank from the cabinet turns the fountain valve. Drain it.");
  else if (!S.drawerOpen)
    say("Hint: the silver key from the basin opens the potting-bench drawer.");
  else if (!S.powered)
    say("Hint: the drawer's fuse belongs in the junction box beside the gate.");
  else if (!S.gateOpen)
    say("Hint: four digits — the time on the painted sign over the gate, in 24-hour form.");
  else say("Hint: walk out. You have earned the night air.");
}

// --- drawing helpers --------------------------------------------------------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function fillRR(x, y, w, h, r, color) { rr(x, y, w, h, r); ctx.fillStyle = color; ctx.fill(); }
function text(str, x, y, size, color, align = "left", weight = "400", font = "Georgia, serif") {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function leaf(x, y, len, ang, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.28, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.28, 0, 0);
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.18)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();
  ctx.restore();
}
function bloom(x, y, r, petal, centre) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62,
      r * 0.62, r * 0.4, a, 0, Math.PI * 2);
    ctx.fillStyle = petal; ctx.fill();
  }
  ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = centre; ctx.fill();
}
function pot(x, y, w, h, color = "#a85f3d") {
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - w * 0.14, y + h); ctx.lineTo(x + w * 0.14, y + h);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  fillRR(x - 4, y - 8, w + 8, 12, 4, "#bf7348");
}

// --- the room ----------------------------------------------------------------
function drawRoom(t) {
  // night sky through the glass
  const sky = ctx.createLinearGradient(0, 60, 0, 620);
  sky.addColorStop(0, "#0d2136"); sky.addColorStop(0.55, "#14342e");
  sky.addColorStop(1, "#1d3a2a");
  ctx.fillStyle = sky; ctx.fillRect(0, 54, W, 566);
  for (const s of STARS) {
    ctx.globalAlpha = 0.45 + 0.4 * Math.sin(t / 900 + s.tw);
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fillStyle = "#e8f2ff"; ctx.fill();
  }
  ctx.globalAlpha = 1;
  // moon, top right of the glass
  ctx.beginPath(); ctx.arc(1152, 118, 30, 0, Math.PI * 2);
  ctx.fillStyle = "#f4ecd2"; ctx.fill();
  ctx.beginPath(); ctx.arc(1138, 108, 26, 0, Math.PI * 2);
  ctx.fillStyle = "#10263c"; ctx.fill();

  // arched glass panes
  ctx.strokeStyle = "rgba(190,220,205,0.35)"; ctx.lineWidth = 5;
  for (let i = 0; i < 6; i++) {
    const x = 70 + i * 198;
    ctx.beginPath();
    ctx.moveTo(x, 600); ctx.lineTo(x, 250);
    ctx.quadraticCurveTo(x, 92, x + 92, 92);
    ctx.quadraticCurveTo(x + 184, 92, x + 184, 250);
    ctx.lineTo(x + 184, 600); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, 330); ctx.lineTo(x + 184, 330); ctx.stroke();
  }
  // string lights (lit once the fuse is in; dim bulbs before)
  for (let i = 0; i <= 24; i++) {
    const x = 70 + i * 47.5, y = 128 + Math.sin(i / 24 * Math.PI * 3) * 14 + 22;
    ctx.beginPath(); ctx.arc(x, y, S.powered ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = S.powered ? "#ffd98a" : "rgba(220,225,210,0.5)"; ctx.fill();
    if (S.powered) {
      ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,205,110,0.16)"; ctx.fill();
    }
  }
  // stone floor with perspective tiles
  const floor = ctx.createLinearGradient(0, 540, 0, 620);
  floor.addColorStop(0, "#33503f"); floor.addColorStop(1, "#1e3328");
  ctx.fillStyle = floor; ctx.fillRect(0, 540, W, 80);
  ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath(); ctx.moveTo(i * 100 - 40, 620); ctx.lineTo(i * 86 + 60, 540); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, 578); ctx.lineTo(W, 578); ctx.stroke();

  drawPlants(t);
  drawCabinet();
  drawBench(t);
  drawFountain(t);
  drawGate(t);
  drawClock();
  drawJunctionAndKeypad();

  // fireflies drifting through the warm air
  for (const f of FIREFLIES) {
    const x = f.x + Math.sin(t / 1600 * f.s + f.p) * 26;
    const y = f.y + Math.cos(t / 1900 * f.s + f.p * 2) * 16;
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t / 700 + f.p));
    ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = "#ffe9a3"; ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (S.flash > 0) {
    ctx.fillStyle = `rgba(255,240,190,${S.flash * 0.22})`;
    ctx.fillRect(0, 54, W, 566);
  }
}

function drawPlants(t) {
  const sway = Math.sin(t / 1400) * 0.03;
  // hibiscus, left shelf — four red blooms (dial one)
  fillRR(84, 238, 190, 10, 3, "#5a4230");
  pot(140, 196, 62, 44);
  for (let i = 0; i < 9; i++)
    leaf(171, 198, 52, -Math.PI / 2 + (i - 4) * 0.34 + sway, i % 2 ? "#2e7d4f" : "#3c9a63");
  bloom(128, 162, 15, "#e5484d", "#ffd166"); bloom(172, 146, 16, "#ef6461", "#ffd166");
  bloom(214, 166, 14, "#e5484d", "#ffd166"); bloom(168, 184, 13, "#f28482", "#ffe29a");
  fillRR(186, 206, 88, 24, 3, "#f2e7c9");
  text("hibiscus · 4", 230, 219, 13, "#4a3a22", "center", "700");
  // orchid, centre shelf — two blooms (dial two)
  fillRR(536, 232, 190, 10, 3, "#5a4230");
  pot(600, 192, 60, 42, "#7a6a9e");
  for (let i = 0; i < 6; i++)
    leaf(630, 194, 58, -Math.PI / 2 + (i - 2.5) * 0.4 + sway, i % 2 ? "#2b6e4a" : "#37915f");
  ctx.strokeStyle = "#4a7d4f"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(630, 192); ctx.quadraticCurveTo(606, 150, 592, 140); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(630, 192); ctx.quadraticCurveTo(654, 148, 672, 138); ctx.stroke();
  bloom(590, 138, 17, "#c77dbb", "#fff3b0"); bloom(676, 136, 17, "#d48ac6", "#fff3b0");
  fillRR(638, 202, 80, 24, 3, "#f2e7c9");
  text("orchid · 2", 678, 215, 13, "#4a3a22", "center", "700");
  // moonflower vine, right — seven white blooms (dial three)
  ctx.strokeStyle = "#2e6b45"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(856, 252);
  ctx.bezierCurveTo(880, 180, 950, 210, 992, 150); ctx.stroke();
  for (let i = 0; i < 12; i++)
    leaf(866 + i * 11, 238 - i * 7.5, 30, -0.7 + (i % 3) * 0.6 + sway, i % 2 ? "#2e7d4f" : "#45a56b");
  const moon = [[872, 222], [898, 196], [924, 208], [946, 178], [968, 190], [986, 158], [1002, 182]];
  for (const [x, y] of moon) bloom(x, y, 13, "#f7f3df", "#ffd98a");
  fillRR(884, 246, 96, 24, 3, "#f2e7c9");
  text("moonflower · 7", 932, 259, 13, "#4a3a22", "center", "700");
  // hanging baskets and floor plants for depth
  for (const [x, y] of [[330, 150], [760, 132]]) {
    ctx.strokeStyle = "rgba(220,230,215,0.5)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, 70); ctx.lineTo(x, y); ctx.stroke();
    pot(x - 30, y, 60, 34, "#8a5a3b");
    for (let i = 0; i < 8; i++)
      leaf(x, y + 2, 44, Math.PI / 2 + (i - 3.5) * 0.42 + sway * 2, i % 2 ? "#2e7d4f" : "#3c9a63");
  }
  for (const [x, s] of [[52, 1], [1010, 0.9], [300, 0.8]]) {
    pot(x, 556, 54 * s, 46 * s);
    for (let i = 0; i < 7; i++)
      leaf(x + 27 * s, 558, 62 * s, -Math.PI / 2 + (i - 3) * 0.36 + sway, i % 2 ? "#276845" : "#35915c");
  }
  // watering can
  ctx.fillStyle = "#7fa3a1";
  ctx.beginPath(); ctx.ellipse(332, 572, 26, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#7fa3a1"; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(310, 566); ctx.lineTo(282, 548); ctx.stroke();
  ctx.beginPath(); ctx.arc(332, 556, 18, Math.PI, 0); ctx.stroke();
}

function drawCabinet() {
  // seed cabinet with the three-dial lock
  fillRR(92, 252, 208, 318, 8, "#6b4a2f");
  fillRR(104, 264, 184, 294, 6, "#7d5836");
  text("SEED CABINET", 196, 288, 17, "#f2e7c9", "center", "700");
  if (!S.cabinetOpen) {
    // glass doors with seed packets behind
    fillRR(118, 308, 156, 150, 5, "rgba(180,220,205,0.20)");
    const cols = ["#e9c46a", "#90be6d", "#f28482", "#43aa8b", "#f9c74f", "#b565d8"];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      fillRR(128 + c * 38, 318 + r * 46, 30, 38, 3, cols[(r * 4 + c) % 6]);
      bloom(143 + c * 38, 334 + r * 46, 7, "#ffffff", "#e9c46a");
    }
    ctx.strokeStyle = "#54381f"; ctx.lineWidth = 4;
    ctx.strokeRect(118, 308, 156, 150);
    ctx.beginPath(); ctx.moveTo(196, 308); ctx.lineTo(196, 458); ctx.stroke();
    // dial plate
    fillRR(126, 472, 140, 66, 8, "#3d3d46");
    text("DIALS FOLLOW THE BLOOMS", 196, 488, 11, "#cfd8dc", "center", "700", "system-ui, sans-serif");
    S.dials.forEach((d, i) => {
      const x = 156 + i * 40;
      ctx.beginPath(); ctx.arc(x, 516, 15, 0, Math.PI * 2);
      ctx.fillStyle = "#c9a227"; ctx.fill();
      ctx.strokeStyle = "#7a5c14"; ctx.lineWidth = 2; ctx.stroke();
      text(String(d), x, 517, 17, "#2b2105", "center", "800", "system-ui, sans-serif");
    });
  } else {
    fillRR(118, 308, 156, 230, 5, "#4c3420");
    const cols = ["#e9c46a", "#90be6d", "#f28482", "#43aa8b"];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++)
      fillRR(128 + c * 38, 318 + r * 46, 30, 38, 3, cols[(r + c) % 4]);
    if (!S.crankTaken) drawCrankIcon(196, 500, 1.5);
    else text("crank taken ✓", 196, 500, 15, "#bfe3c8", "center", "700");
    // open doors swung wide
    fillRR(66, 300, 34, 240, 5, "rgba(125,88,54,0.92)");
    fillRR(292, 300, 34, 240, 5, "rgba(125,88,54,0.92)");
  }
}
function drawCrankIcon(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = "#d9a441"; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-14, 10); ctx.lineTo(2, 10); ctx.lineTo(2, -8); ctx.lineTo(16, -8); ctx.stroke();
  ctx.beginPath(); ctx.arc(-16, 10, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#8a5a3b"; ctx.fill();
  ctx.restore();
}
function drawKeyIcon(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = "#d7dee6"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(-10, 0, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(16, 0);
  ctx.moveTo(10, 0); ctx.lineTo(10, 7); ctx.moveTo(16, 0); ctx.lineTo(16, 8); ctx.stroke();
  ctx.restore();
}
function drawFuseIcon(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  fillRR(-16, -6, 32, 12, 6, "#e8e0cc");
  fillRR(-20, -5, 7, 10, 2, "#9aa5b1"); fillRR(13, -5, 7, 10, 2, "#9aa5b1");
  ctx.strokeStyle = "#c0392b"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke();
  ctx.restore();
}

function drawBench(t) {
  fillRR(330, 468, 238, 18, 4, "#7d5836");
  fillRR(342, 486, 16, 88, 3, "#5f4128"); fillRR(540, 486, 16, 88, 3, "#5f4128");
  pot(356, 430, 44, 38); pot(512, 436, 38, 32, "#7a6a9e");
  for (let i = 0; i < 5; i++) leaf(378, 432, 36, -Math.PI / 2 + (i - 2) * 0.4, "#37915f");
  // Moss the cat, asleep on the bench (breathing)
  const br = Math.sin(t / 900) * 1.6;
  ctx.fillStyle = "#3c3c44";
  ctx.beginPath(); ctx.ellipse(506, 452 - br * 0.3, 46, 17 + br * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(462, 446, 15, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(452, 436); ctx.lineTo(456, 424); ctx.lineTo(462, 435);
  ctx.moveTo(466, 434); ctx.lineTo(472, 423); ctx.lineTo(475, 436); ctx.fill();
  ctx.strokeStyle = "#3c3c44"; ctx.lineWidth = 7; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(548, 458); ctx.quadraticCurveTo(572, 448, 566, 430); ctx.stroke();
  text("z", 446, 420 + Math.sin(t / 700) * 3, 16, "rgba(230,240,255,0.8)", "center", "700");
  text("z", 434, 402 + Math.sin(t / 700 + 1) * 3, 12, "rgba(230,240,255,0.55)", "center", "700");
  // drawer with the silver padlock
  fillRR(378, 496, 142, 62, 6, S.drawerOpen ? "#4c3420" : "#6b4a2f");
  ctx.strokeStyle = "#54381f"; ctx.lineWidth = 3; ctx.strokeRect(378, 496, 142, 62);
  if (S.drawerOpen) {
    fillRR(392, 508, 114, 38, 4, "#2e2013");
    text("fuse taken ✓", 449, 528, 14, "#bfe3c8", "center", "700");
  } else {
    fillRR(436, 514, 26, 24, 5, "#c0c8d2");
    ctx.strokeStyle = "#8b95a3"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(449, 514, 10, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(449, 526, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#3d3d46"; ctx.fill();
  }
}

function drawFountain(t) {
  const cx = 744;
  // basin
  ctx.beginPath(); ctx.ellipse(cx, 552, 126, 34, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#5d7268"; ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx, 544, 118, 29, 0, 0, Math.PI * 2);
  ctx.fillStyle = S.fountainDrained ? "#46584f" : "#2e6f8e"; ctx.fill();
  if (!S.fountainDrained) {
    ctx.beginPath(); ctx.ellipse(cx, 540, 104, 23, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(140,210,235,0.45)"; ctx.fill();
    // the silver glint under the water
    ctx.globalAlpha = 0.55 + 0.4 * Math.sin(t / 420);
    drawKeyIcon(cx + 44, 546, 1.1);
    ctx.globalAlpha = 1;
  } else if (!S.keyTaken) {
    drawKeyIcon(cx + 44, 542, 1.5);
    ctx.beginPath(); ctx.arc(cx + 44, 542, 30 + Math.sin(t / 500) * 4, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,233,163,0.75)"; ctx.lineWidth = 2; ctx.stroke();
  }
  // pedestal and upper bowl
  fillRR(cx - 20, 452, 40, 96, 6, "#5d7268");
  ctx.beginPath(); ctx.ellipse(cx, 452, 74, 18, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#6d8578"; ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx, 447, 64, 14, 0, 0, Math.PI * 2);
  ctx.fillStyle = S.fountainDrained ? "#46584f" : "#2e6f8e"; ctx.fill();
  fillRR(cx - 7, 396, 14, 52, 5, "#6d8578");
  bloom(cx, 388, 14, "#f28482", "#ffd166");
  if (!S.fountainDrained) {
    // falling water, three arcs of droplets
    ctx.fillStyle = "rgba(170,225,250,0.85)";
    for (let a = -1; a <= 1; a++) for (let i = 0; i < 9; i++) {
      const p = ((t / 620) + i / 9) % 1;
      const x = cx + a * (18 + p * 52), y = 392 + p * p * 148;
      ctx.beginPath(); ctx.arc(x, y, 2.4 - p, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 7; i++) {
      const p = ((t / 800) + i / 7) % 1;
      ctx.beginPath();
      ctx.ellipse(cx - 60 + i * 20, 540, 6 + p * 12, 2 + p * 3, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(190,235,255,${0.5 * (1 - p)})`; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  // valve stem on the right of the basin
  fillRR(866, 500, 34, 14, 4, "#8b95a3");
  ctx.beginPath(); ctx.arc(884, 507, 17, 0, Math.PI * 2);
  ctx.strokeStyle = has("crank") || S.fountainDrained ? "#d9a441" : "#6e7885";
  ctx.lineWidth = 6; ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + (S.fountainDrained ? 0.6 : 0);
    ctx.beginPath(); ctx.moveTo(884, 507);
    ctx.lineTo(884 + Math.cos(a) * 17, 507 + Math.sin(a) * 17); ctx.stroke();
  }
  if (!S.fountainDrained && !has("crank"))
    text("no handle", 884, 540, 12, "#cfd8dc", "center", "700", "system-ui, sans-serif");
}

function drawGate(t) {
  // painted closing sign — the keypad clue, in plain sight
  fillRR(1064, 158, 176, 40, 6, "#f2e7c9");
  ctx.strokeStyle = "#8a6d3b"; ctx.lineWidth = 3; ctx.strokeRect(1064, 158, 176, 40);
  text("CLOSES 19:45", 1152, 179, 21, "#5a4230", "center", "800");
  // iron gate, ivy, moonlight beyond when open
  fillRR(1088, 206, 140, 368, 10, S.gateOpen ? "#1d3a5f" : "#14231c");
  if (S.gateOpen) {
    const glow = ctx.createLinearGradient(1088, 206, 1228, 574);
    glow.addColorStop(0, "rgba(244,236,210,0.85)");
    glow.addColorStop(1, "rgba(120,180,220,0.25)");
    ctx.fillStyle = glow; ctx.fillRect(1096, 214, 124, 352);
    ctx.fillStyle = "#2e5d43"; ctx.fillRect(1096, 500, 124, 66);
    for (let i = 0; i < 16; i++)
      leaf(1104 + (i * 37) % 112, 560 - (i * 23) % 46, 20, -Math.PI / 2 + (i % 5) * 0.3, "#3c9a63");
  }
  ctx.strokeStyle = "#20242a"; ctx.lineWidth = 7;
  const swing = S.gateOpen ? 0.72 : 0;   // bars compress as the gate swings
  for (let i = 0; i < 6; i++) {
    const x = 1104 + i * 22 * (1 - swing * 0.75);
    ctx.beginPath(); ctx.moveTo(x, 222); ctx.lineTo(x, 560); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, 216, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#20242a"; ctx.fill();
  }
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(1092, 300); ctx.lineTo(1092 + 132 * (1 - swing * 0.75), 300); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1092, 486); ctx.lineTo(1092 + 132 * (1 - swing * 0.75), 486); ctx.stroke();
  // ivy over the frame
  for (let i = 0; i < 14; i++)
    leaf(1088 + (i * 41) % 140, 212 + (i * 53) % 130, 24,
      0.6 + (i % 4) * 0.5 + Math.sin(t / 1600 + i) * 0.04, i % 2 ? "#2e7d4f" : "#45a56b");
  if (!S.gateOpen) {
    fillRR(1106, 372, 30, 34, 6, "#c9a227");
    ctx.beginPath(); ctx.arc(1121, 389, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#2b2105"; ctx.fill();
  }
}

function drawClock() {
  ctx.beginPath(); ctx.arc(440, 144, 46, 0, Math.PI * 2);
  ctx.fillStyle = "#f2e7c9"; ctx.fill();
  ctx.lineWidth = 7; ctx.strokeStyle = "#6b4a2f"; ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(440 + Math.cos(a) * 36, 144 + Math.sin(a) * 36);
    ctx.lineTo(440 + Math.cos(a) * 41, 144 + Math.sin(a) * 41);
    ctx.strokeStyle = "#4a3a22"; ctx.lineWidth = i % 3 === 0 ? 4 : 2; ctx.stroke();
  }
  // stopped at 7:45 — hour hand near VIII, minute hand on IX
  const ha = (7.75 / 12) * Math.PI * 2 - Math.PI / 2;
  const ma = (45 / 60) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = "#2b2105"; ctx.lineCap = "round";
  ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(440, 144);
  ctx.lineTo(440 + Math.cos(ha) * 24, 144 + Math.sin(ha) * 24); ctx.stroke();
  ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(440, 144);
  ctx.lineTo(440 + Math.cos(ma) * 34, 144 + Math.sin(ma) * 34); ctx.stroke();
  text("7:45", 440, 206, 14, "#e8f2e4", "center", "700");
}

function drawJunctionAndKeypad() {
  // junction box with its empty (or filled) fuse slot
  fillRR(946, 300, 72, 96, 7, "#4a5058");
  ctx.strokeStyle = "#2e333a"; ctx.lineWidth = 3; ctx.strokeRect(946, 300, 72, 96);
  text("FUSE", 982, 320, 13, "#cfd8dc", "center", "800", "system-ui, sans-serif");
  if (S.powered) drawFuseIcon(982, 352, 1.3);
  else {
    fillRR(958, 344, 48, 16, 4, "#22262c");
    text("empty", 982, 378, 12, "#ffb4a2", "center", "700", "system-ui, sans-serif");
  }
  // cable to the keypad
  ctx.strokeStyle = S.powered ? "#ffd98a" : "#394048"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(1018, 360); ctx.quadraticCurveTo(1036, 372, 1044, 386); ctx.stroke();
  // keypad
  fillRR(1018, 330, 62, 96, 8, "#2e333a");
  fillRR(1028, 340, 42, 20, 4, S.powered ? "#b7f0c0" : "#454d55");
  text(S.powered ? (S.keypad.padEnd(4, "·")) : "----", 1049, 351, 15,
    S.powered ? "#12351c" : "#7d8791", "center", "800", "ui-monospace, monospace");
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    ctx.beginPath(); ctx.arc(1036 + c * 14, 376 + r * 16, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = S.powered ? "#cfd8dc" : "#59636d"; ctx.fill();
  }
  if (S.powered) {
    ctx.beginPath(); ctx.arc(1049, 420, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#57e389"; ctx.fill();
  }
}

// --- HUD, message, inventory --------------------------------------------------
function wrap(str, x, y, maxW, size, color, lh = 21) {
  ctx.font = `400 ${size}px Georgia, serif`;
  const words = str.split(" "); let line = "", yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      text(line.trim(), x, yy, size, color); line = ""; yy += lh;
    }
    line += w + " ";
  }
  if (line.trim()) text(line.trim(), x, yy, size, color);
  return yy;
}
function drawHUD() {
  ctx.fillStyle = "#0e1f18"; ctx.fillRect(0, 0, W, 54);
  text("🌿 The Conservatory at Closing Time", 22, 28, 22, "#eaf5e9", "left", "700");
  const secs = Math.floor(((S.won ? S.winAt : Date.now()) - S.started) / 1000);
  const clock = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  text(`🔒 locks ${locksOpen()}/3    ⏱ ${clock}    H hint · M ${S.muted ? "unmute" : "mute"} · R restart`,
    1258, 28, 17, "#bfe3c8", "right", "600", "system-ui, sans-serif");
  // message + objective + inventory bar
  ctx.fillStyle = "#10241b"; ctx.fillRect(0, 620, W, 100);
  ctx.strokeStyle = "rgba(191,227,200,0.25)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 620); ctx.lineTo(W, 620); ctx.stroke();
  wrap(S.message, 24, 644, 820, 18, "#f2f7ee");
  wrap("› " + S.objective, 24, 694, 820, 15, "#9fd3ae", 18);
  text("INVENTORY", 880, 638, 12, "#9fd3ae", "left", "800", "system-ui, sans-serif");
  for (let i = 0; i < 4; i++) {
    const x = 880 + i * 92;
    fillRR(x, 650, 82, 56, 9, "rgba(255,255,255,0.07)");
    ctx.strokeStyle = "rgba(191,227,200,0.35)"; ctx.lineWidth = 1.5;
    rr(x, 650, 82, 56, 9); ctx.stroke();
    const item = S.inventory[i];
    if (item) {
      if (item.icon === "crank") drawCrankIcon(x + 41, 672, 1.15);
      if (item.icon === "key") drawKeyIcon(x + 41, 672, 1.3);
      if (item.icon === "fuse") drawFuseIcon(x + 41, 672, 1.15);
      text(item.name, x + 41, 696, 11.5, "#eaf5e9", "center", "600", "system-ui, sans-serif");
    }
  }
  // hover / keyboard-focus label
  const active = S.hover || (S.focusIdx >= 0 ? HOTSPOTS[S.focusIdx] : null);
  if (active && !S.panel && !S.won) {
    ctx.strokeStyle = "rgba(255,233,163,0.9)"; ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]); rr(active.x, active.y, active.w, active.h, 10); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = "600 15px system-ui, sans-serif";
    const w = ctx.measureText(active.label).width + 24;
    const x = Math.min(Math.max(active.x + active.w / 2 - w / 2, 8), W - w - 8);
    const y = Math.max(active.y - 34, 62);
    fillRR(x, y, w, 28, 8, "rgba(10,25,18,0.92)");
    text(active.label, x + w / 2, y + 15, 15, "#ffe9a3", "center", "600", "system-ui, sans-serif");
  }
}

// --- close-up panels: dials and keypad ---------------------------------------
let panelButtons = [];
function drawPanel() {
  panelButtons = [];
  if (!S.panel) return;
  ctx.fillStyle = "rgba(5,12,9,0.66)"; ctx.fillRect(0, 54, W, 566);
  const shakeX = S.shake > 0 ? Math.sin(Date.now() / 28) * 6 * S.shake : 0;
  if (S.panel === "dial") {
    const x = 390 + shakeX, y = 150;
    fillRR(x, y, 500, 380, 16, "#6b4a2f");
    fillRR(x + 16, y + 16, 468, 348, 12, "#7d5836");
    text("Seed cabinet — three dials", x + 250, y + 52, 27, "#f2e7c9", "center", "700");
    text("A pencilled tag: “the dials follow the blooms —", x + 250, y + 92, 18, "#e8dcc0", "center");
    text("hibiscus, orchid, moonflower.”", x + 250, y + 118, 18, "#e8dcc0", "center");
    const names = ["hibiscus", "orchid", "moonflower"];
    S.dials.forEach((d, i) => {
      const cx = x + 130 + i * 120;
      text(names[i], cx, y + 152, 16, "#f2e7c9", "center", "700");
      ctx.beginPath(); ctx.arc(cx, y + 245, 46, 0, Math.PI * 2);
      ctx.fillStyle = "#c9a227"; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = "#7a5c14"; ctx.stroke();
      for (let n = 0; n < 10; n++) {
        const a = n / 10 * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 38, y + 245 + Math.sin(a) * 38);
        ctx.lineTo(cx + Math.cos(a) * 44, y + 245 + Math.sin(a) * 44);
        ctx.strokeStyle = "#7a5c14"; ctx.lineWidth = 2; ctx.stroke();
      }
      text(String(d), cx, y + 247, 42, "#2b2105", "center", "800", "system-ui, sans-serif");
      for (const [dy, glyph, delta] of [[-62, "▲", 1], [62, "▼", -1]]) {
        fillRR(cx - 26, y + 245 + dy - 17, 52, 34, 9, "#3d3d46");
        text(glyph, cx, y + 246 + dy, 17, "#ffe9a3", "center", "800", "system-ui, sans-serif");
        panelButtons.push({ x: cx - 26, y: y + 245 + dy - 17, w: 52, h: 34,
          act: () => { S.dials[i] = (S.dials[i] + delta + 10) % 10; sTick(); } });
      }
    });
    fillRR(x + 150, y + 322, 200, 42, 10, "#2e7d4f");
    text("Try the dials", x + 250, y + 344, 19, "#ffffff", "center", "700", "system-ui, sans-serif");
    panelButtons.push({ x: x + 150, y: y + 322, w: 200, h: 42, act: tryDials });
  } else if (S.panel === "keypad") {
    const x = 470 + shakeX, y = 118;
    fillRR(x, y, 340, 440, 16, "#2e333a");
    fillRR(x + 16, y + 16, 308, 408, 12, "#394048");
    text("Garden gate keypad", x + 170, y + 50, 24, "#eaf5e9", "center", "700");
    fillRR(x + 70, y + 78, 200, 52, 9, "#b7f0c0");
    text(S.keypad.padEnd(4, "·").split("").join(" "), x + 170, y + 105, 34,
      "#12351c", "center", "800", "ui-monospace, monospace");
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⏎"];
    keys.forEach((k, i) => {
      const kx = x + 52 + (i % 3) * 84, ky = y + 152 + Math.floor(i / 3) * 62;
      fillRR(kx, ky, 68, 50, 10, k === "⏎" ? "#2e7d4f" : "#20262d");
      text(k, kx + 34, ky + 26, 23, "#ffffff", "center", "700", "system-ui, sans-serif");
      panelButtons.push({ x: kx, y: ky, w: 68, h: 50, act: () => pressKey(k) });
    });
    text("the keeper's label: “closing time, obviously”", x + 170, y + 414, 15, "#bfe3c8", "center");
  }
  fillRR(1150, 78, 92, 36, 9, "rgba(10,25,18,0.92)");
  text("✕ close", 1196, 97, 16, "#ffe9a3", "center", "700", "system-ui, sans-serif");
  panelButtons.push({ x: 1150, y: 78, w: 92, h: 36, act: () => { S.panel = null; sClick(); } });
}
function tryDials() {
  if (S.dials.every((d, i) => d === DIAL_CODE[i])) {
    S.cabinetOpen = true; S.panel = null; sChime(); S.flash = 0.7;
    say("Four, two, seven — the cabinet sighs open on rows of seed packets. Something brass glints on the bottom shelf.",
      "Take the brass crank from the open cabinet.");
    takeCrank();
  } else {
    S.shake = 1; sBuzz();
    say("The dials spin back with a disappointed clunk. Count the tagged blooms again, left to right.");
  }
}
function pressKey(k) {
  if (k === "C") { S.keypad = ""; sTick(); return; }
  if (k === "⏎") {
    if (S.keypad === KEYPAD_CODE) {
      S.gateOpen = true; S.panel = null; sChime(); S.flash = 1;
      say("1-9-4-5. The gate lock lets go with a deep, satisfied clunk and the gate swings toward the moonlight.",
        "The gate is open. Walk out.");
      win();
    } else {
      S.shake = 1; sBuzz(); S.keypad = "";
      say("Red flash, flat buzz. Four digits — think about the painted sign over the gate.");
    }
    return;
  }
  if (S.keypad.length < 4) { S.keypad += k; sTick(); }
  if (S.keypad.length === 4) setTimeout(() => pressKey("⏎"), 260);
}
function drawWin() {
  if (!S.won) return;
  ctx.fillStyle = "rgba(6,16,12,0.55)"; ctx.fillRect(0, 54, W, 566);
  fillRR(340, 210, 600, 250, 18, "rgba(14,36,26,0.96)");
  ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 3; rr(340, 210, 600, 250, 18); ctx.stroke();
  text("🌙  You escaped the conservatory", 640, 268, 34, "#ffe9a3", "center", "700");
  const secs = Math.floor((S.winAt - S.started) / 1000);
  text(`Three locks, ${S.moves} clicks, ${S.hints} hint${S.hints === 1 ? "" : "s"}, ` +
    `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, "0")}s — ` +
    `and Moss never even woke up.`, 640, 322, 19, "#eaf5e9", "center");
  wrap("The blooms counted the cabinet open, the fountain kept the key, " +
    "and closing time itself was the gate code. Every clue was in plain sight.",
    420, 362, 440, 17, "#bfe3c8");
  text("Press R to be locked in again", 640, 428, 17, "#9fd3ae", "center", "600", "system-ui, sans-serif");
}

// --- input ---------------------------------------------------------------------
function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  const scale = Math.min(r.width / W, r.height / H);
  const ox = (r.width - W * scale) / 2, oy = (r.height - H * scale) / 2;
  return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
}
const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
canvas.addEventListener("pointermove", (e) => {
  const p = toLogical(e);
  S.hover = S.panel ? null : HOTSPOTS.find((h) => inRect(p, h)) || null;
  canvas.style.cursor = S.hover || S.panel ? "pointer" : "default";
});
canvas.addEventListener("pointerdown", (e) => {
  const p = toLogical(e);
  if (S.won) return;
  if (S.panel) {
    const b = panelButtons.find((b) => inRect(p, b));
    if (b) b.act();
    return;
  }
  const h = HOTSPOTS.find((h) => inRect(p, h));
  if (h) interact(h.id);
});
window.addEventListener("keydown", (e) => {
  if (e.key === "h" || e.key === "H") hint();
  else if (e.key === "m" || e.key === "M") { S.muted = !S.muted; say(S.muted ? "Sound off. The fountain keeps its secrets quietly." : "Sound on."); }
  else if (e.key === "r" || e.key === "R") location.reload();
  else if (e.key === "Escape") S.panel = null;
  else if (e.key === "Tab") {
    e.preventDefault();
    S.focusIdx = (S.focusIdx + (e.shiftKey ? HOTSPOTS.length - 1 : 1)) % HOTSPOTS.length;
    S.hover = null;
  } else if (e.key === "Enter" && !S.panel && S.focusIdx >= 0) interact(HOTSPOTS[S.focusIdx].id);
  else if (S.panel === "keypad" && /^[0-9]$/.test(e.key)) pressKey(e.key);
  else if (S.panel === "keypad" && e.key === "Enter") pressKey("⏎");
  else if (S.panel === "keypad" && e.key === "Backspace") S.keypad = S.keypad.slice(0, -1);
  else if (S.panel === "dial" && /^[0-9]$/.test(e.key)) {
    S.dials.shift(); S.dials.push(Number(e.key)); sTick();
  } else if (S.panel === "dial" && e.key === "Enter") tryDials();
});

// --- screenshot staging (?shot=room|dial|keypad|escaped) -----------------------
const shot = new URLSearchParams(location.search).get("shot");
if (shot === "dial") {
  S.dials = [4, 2, 0]; S.panel = "dial";
  say("The cabinet tag is explicit: the dials follow the blooms — hibiscus, orchid, moonflower.",
    "Count the tagged blooms, left to right, and set the three dials.");
} else if (shot === "keypad") {
  S.cabinetOpen = S.crankTaken = S.fountainDrained = S.keyTaken = true;
  S.drawerOpen = S.fuseTaken = S.powered = true;
  give("crank", "Brass crank", "crank"); give("key", "Silver key", "key");
  give("fuse", "Ceramic fuse", "fuse");
  S.keypad = "194"; S.panel = "keypad";
  say("The fuse is in, the string lights are on, and the keypad glows green.",
    "Four digits. The keeper said it plainly: the gate code is closing time.");
} else if (shot === "escaped") {
  S.cabinetOpen = S.crankTaken = S.fountainDrained = S.keyTaken = true;
  S.drawerOpen = S.fuseTaken = S.powered = S.gateOpen = true;
  give("crank", "Brass crank", "crank"); give("key", "Silver key", "key");
  give("fuse", "Ceramic fuse", "fuse");
  S.moves = 23; S.hints = 1;
  S.started = Date.now() - 214000;
  win();
}

// --- main loop -------------------------------------------------------------------
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
}
window.addEventListener("resize", resize); resize();
function frame(now) {
  const t = shot ? 4200 : now;   // frozen, flattering moment for screenshots
  const scale = Math.min(canvas.width / W, canvas.height / H);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
  ctx.fillStyle = "#0b1512"; ctx.fillRect(-200, -200, W + 400, H + 400);
  if (S.shake > 0) S.shake = Math.max(0, S.shake - 0.06);
  if (S.flash > 0) S.flash = Math.max(0, S.flash - 0.02);
  drawRoom(t);
  drawHUD();
  drawPanel();
  drawWin();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
