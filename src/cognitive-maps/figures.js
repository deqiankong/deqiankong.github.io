(() => {
"use strict";
const CALM = !!window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;   // then nothing moves by itself
/* ============================================================ shared helpers */
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const DPR = () => window.devicePixelRatio || 1;
const INK = () => css("--ink") || "#161513", RULE = () => css("--rule") || "#d8d5cb", MUTED = () => css("--muted") || "#5d5b56";
const PAPER = () => css("--paper") || "#fffdf6";
const WALL = "#dcd9cf";
const SERIF = () => css("--serif") || "serif";
const REGION = ["#0072B2", "#E69F00", "#009E73", "#CC79A7", "#D55E00", "#56B4E9"];
const VIR = [[68,1,84],[71,44,122],[59,81,139],[44,113,142],[33,144,141],[39,173,129],[92,200,99],[170,220,50],[253,231,37]];
function viridis(u) {
  u = Math.max(0, Math.min(1, u)) * 8; const i = Math.min(7, Math.floor(u)), f = u - i, a = VIR[i], b = VIR[i + 1];
  return `rgb(${a[0] + (b[0] - a[0]) * f | 0},${a[1] + (b[1] - a[1]) * f | 0},${a[2] + (b[2] - a[2]) * f | 0})`;
}
function sizeCanvas(c, aspect, maxW) {
  const w = Math.min(c.parentElement.clientWidth, maxW || 1e9), r = DPR();
  c.style.width = w + "px"; c.style.height = (w * aspect) + "px"; c.width = Math.round(w * r); c.height = Math.round(w * aspect * r); return r;
}
function sizeFixed(c, hCss, maxW) {
  const w = Math.min(c.parentElement.clientWidth, maxW || 1e9), r = DPR();
  c.style.width = w + "px"; c.style.height = hCss + "px"; c.width = Math.round(w * r); c.height = Math.round(hCss * r); return r;
}
function seg(fig, key, onchange) {
  const el = fig.querySelector(`.seg[data-k="${key}"]`); if (!el) return;
  el.querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
    el.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); onchange(b.dataset.v);
  }));
}
function onVisible(el, cb) {
  if (!("IntersectionObserver" in window)) { cb(true); return; }
  new IntersectionObserver(es => es.forEach(e => cb(e.isIntersecting)), { threshold: 0.02 }).observe(el);
}
function loop(fn) { let last = performance.now(); (function tick(now) { const dt = Math.min(.1, (now - last) / 1000); last = now; fn(dt); requestAnimationFrame(tick); })(last); }
function star(g, x, y, R, fill, stroke, lw) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * .45 : R; g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); }
  g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = stroke; g.stroke();
}
function dot(g, x, y, R, fill, stroke, lw) { g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); } }
function b64bytes(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
async function gunzip(u8) {
  const st = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(st).arrayBuffer());
}
async function gzJSON(id) { const el = document.getElementById(id); return JSON.parse(new TextDecoder().decode(await gunzip(b64bytes(el.textContent.trim())))); }
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function fmtT(t) { return t >= 10000 ? t.toLocaleString("en-US") : String(t); }

/* grid maze drawn as cells: free list of [row, col] on an nx x ny grid */
function gridView(c, ny, nx) {
  const W = c.width, H = c.height, s = Math.min(W / nx, H / ny), ox = (W - nx * s) / 2, oy = (H - ny * s) / 2;
  return { s, ox, oy, X: j => ox + j * s, Y: i => oy + i * s, cx: j => ox + (j + .5) * s, cy: i => oy + (i + .5) * s,
           at: (px, py) => [Math.floor((py - oy) / s), Math.floor((px - ox) / s)] };
}

/* ============================================================ six-room maze (Figures 2, 5, 8) */
let SIX = null;
async function sixRooms() {
  if (SIX) return SIX;
  const d = await gzJSON("gz-six");
  const { nx, ny } = d, n = d.cells.length, rc = d.cells.map(k => [Math.floor(k / nx), k % nx]);
  const id = new Int32Array(nx * ny).fill(-1); d.cells.forEach((k, i) => id[k] = i);
  const free = (i, j) => i >= 0 && j >= 0 && i < ny && j < nx && id[i * nx + j] >= 0;
  // nine options (eight neighbours or stay); a diagonal needs both side cells free; blocked moves stay
  const nbr = rc.map(([i, j]) => { const r = []; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    if (!(di || dj) || !free(i + di, j + dj)) continue; if (di && dj && !(free(i + di, j) && free(i, j + dj))) continue; r.push(id[(i + di) * nx + j + dj]); } return r; });
  const ld = new Float32Array(b64bytes(d.logdiag_b64).buffer);              // log p(x|x,t), (scales, n)
  const mds = new Int16Array(b64bytes(d.mds_b64).buffer);                   // (frames, n, 2)
  function step(v, w) { for (let x = 0; x < n; x++) { const nb = nbr[x]; let s = (9 - nb.length) * v[x]; for (const y of nb) s += v[y]; w[x] = s / 9; } }
  function bfs(s) { const D = new Int32Array(n).fill(-1), Q = [s]; D[s] = 0; for (let k = 0; k < Q.length; k++) { const u = Q[k]; for (const v of nbr[u]) if (D[v] < 0) { D[v] = D[u] + 1; Q.push(v); } } return D; }
  const cellAt = (i, j) => free(i, j) ? id[i * nx + j] : -1;
  return SIX = { ...d, n, rc, nbr, ld, mds, step, bfs, cellAt };
}
function drawSix(c, M, colourOf, opts = {}) {
  const g = c.getContext("2d"), V = gridView(c, M.ny, M.nx);
  g.clearRect(0, 0, c.width, c.height); g.fillStyle = WALL; g.fillRect(V.ox, V.oy, M.nx * V.s, M.ny * V.s);
  for (let k = 0; k < M.n; k++) { const [i, j] = M.rc[k]; g.fillStyle = colourOf(k); g.fillRect(V.X(j), V.Y(i), V.s + .5, V.s + .5); }
  return V;
}

/* ------------------------------------------------------------ Figure 1: the latent-learning rat */
function initRat() {
  const fig = document.getElementById("fig-rat"); if (!fig) return;
  const cv = document.getElementById("rat-maze"), ch = document.getElementById("rat-chart"), rd = document.getElementById("rat-read");
  const btn = document.getElementById("rat-play"), rst = document.getElementById("rat-reset");
  // a perfect maze of R x C rooms carved by a seeded depth-first search, drawn on a (2R+1) x (2C+1) grid
  const R = 5, C = 9, ny = 2 * R + 1, nx = 2 * C + 1, rnd = mulberry(7);
  const open = new Uint8Array(nx * ny), seen = new Uint8Array(R * C), stack = [[R - 1, 0]]; seen[(R - 1) * C] = 1; open[(2 * (R - 1) + 1) * nx + 1] = 1;
  while (stack.length) {
    const [r, c] = stack[stack.length - 1], opts = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([dr, dc]) => r + dr >= 0 && r + dr < R && c + dc >= 0 && c + dc < C && !seen[(r + dr) * C + c + dc]);
    if (!opts.length) { stack.pop(); continue; }
    const [dr, dc] = opts[Math.floor(rnd() * opts.length)], r2 = r + dr, c2 = c + dc; seen[r2 * C + c2] = 1;
    open[(2 * r + 1 + dr) * nx + 2 * c + 1 + dc] = 1; open[(2 * r2 + 1) * nx + 2 * c2 + 1] = 1; stack.push([r2, c2]);
  }
  const S = (2 * (R - 1) + 1) * nx + 1, G = 1 * nx + 2 * (C - 1) + 1;     // start bottom-left room, goal top-right room
  const nb = k => [k - nx, k + nx, k - 1, k + 1].filter(v => open[v]);
  const dist = (() => { const D = new Int32Array(nx * ny).fill(-1), Q = [G]; D[G] = 0; for (let i = 0; i < Q.length; i++) for (const v of nb(Q[i])) if (D[v] < 0) { D[v] = D[Q[i]] + 1; Q.push(v); } return D; })();
  // the whole experiment is simulated up front, so any day can be replayed
  const DAYS = 16, FOOD = 11;
  let runs, day = 1, idx = 0, frac = 0, running = false, pause = 0, seed = 11;
  function simulate() {
    const rr = mulberry(seed++), visits = new Float32Array(nx * ny); runs = [];
    let distV = null;
    for (let d = 1; d <= DAYS; d++) {
      if (d === FOOD) {                                   // food appears: distances to the goal through corridors already walked
        distV = new Int32Array(nx * ny).fill(1e9); distV[G] = 0; const Q = [G];
        for (let i = 0; i < Q.length; i++) for (const v of nb(Q[i])) if (visits[v] > 0 && distV[v] > distV[Q[i]] + 1) { distV[v] = distV[Q[i]] + 1; Q.push(v); }
      }
      const before = Float32Array.from(visits), path = [S]; let pos = S, prev = -1, err = 0, lost = false;
      while (pos !== G && path.length < 20000) {
        let next;
        if (distV) { const o = nb(pos).filter(v => visits[v] > 0); next = o.reduce((a, b) => distV[b] < distV[a] ? b : a, o[0]); }
        else { let o = nb(pos); if (o.length > 1) o = o.filter(v => v !== prev); next = o[Math.floor(rr() * o.length)]; }
        if (dist[next] > dist[pos] && !lost) { err++; lost = true; }       // a wrong turn: leaving the route to the goal
        if (dist[next] < dist[pos]) lost = false;
        prev = pos; pos = next; visits[pos] += 1; path.push(pos);
      }
      runs.push({ path, err, before, fed: d >= FOOD });
    }
  }
  function setDay(d, atEnd) { day = Math.max(1, Math.min(DAYS, d)); daySl.value = day; idx = atEnd ? runs[day - 1].path.length - 1 : 0; frac = 0; draw(); }
  function reset() { simulate(); running = false; btn.textContent = "play"; setDay(1, false); }
  function rat(g, x, y, ang, s) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.strokeStyle = "#8b7d74"; g.lineWidth = s * .09; g.lineCap = "round"; g.beginPath(); g.moveTo(-s * .55, 0); g.bezierCurveTo(-s * .95, s * .1, -s * 1.05, -s * .35, -s * 1.35, -s * .2); g.stroke();
    g.fillStyle = "#9c9189"; g.beginPath(); g.ellipse(-s * .1, 0, s * .52, s * .32, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(s * .25, -s * .22); g.quadraticCurveTo(s * .75, -s * .05, s * .78, 0); g.quadraticCurveTo(s * .75, s * .05, s * .25, s * .22); g.fill();
    g.fillStyle = "#e7a7a2"; g.beginPath(); g.arc(s * .3, -s * .24, s * .13, 0, 7); g.arc(s * .3, s * .24, s * .13, 0, 7); g.fill();
    g.fillStyle = "#161513"; g.beginPath(); g.arc(s * .52, -s * .09, s * .04, 0, 7); g.arc(s * .52, s * .09, s * .04, 0, 7); g.fill();
    g.fillStyle = "#e7a7a2"; g.beginPath(); g.arc(s * .79, 0, s * .045, 0, 7); g.fill();
    g.restore();
  }
  function cheese(g, x, y, s) {
    g.fillStyle = "#f2c94c"; g.strokeStyle = "#b8901f"; g.lineWidth = s * .05;
    g.beginPath(); g.moveTo(x - s * .45, y + s * .3); g.lineTo(x + s * .45, y + s * .3); g.lineTo(x + s * .45, y - s * .05); g.lineTo(x - s * .45, y + s * .3 - s * .05); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#d9a92e"; dot(g, x + s * .1, y + s * .15, s * .07, "#d9a92e"); dot(g, x + s * .3, y + s * .2, s * .05, "#d9a92e");
  }
  function draw() {
    sizeCanvas(cv, ny / nx, 560); const g = cv.getContext("2d"), V = gridView(cv, ny, nx), r = DPR(), run = runs[day - 1];
    const visits = Float32Array.from(run.before); for (let q = 1; q <= idx; q++) visits[run.path[q]] += 1;
    g.clearRect(0, 0, cv.width, cv.height);
    let vmax = 1; for (let k = 0; k < nx * ny; k++) vmax = Math.max(vmax, visits[k]);
    g.fillStyle = "#ece8de"; g.fillRect(V.ox, V.oy, nx * V.s, ny * V.s);
    for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) { const k = i * nx + j; if (!open[k]) continue;
      g.fillStyle = PAPER(); g.fillRect(V.X(j) - .5, V.Y(i) - .5, V.s + 1, V.s + 1);
      if (visits[k]) { g.fillStyle = `rgba(214,160,52,${.12 + .45 * Math.sqrt(visits[k] / vmax)})`; g.fillRect(V.X(j) - .5, V.Y(i) - .5, V.s + 1, V.s + 1); } }
    g.strokeStyle = INK(); g.lineWidth = 1.6 * r; g.lineCap = "square"; g.beginPath();
    for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) { const k = i * nx + j; if (!open[k]) continue; const x0 = V.X(j), y0 = V.Y(i), s1 = V.s;
      if (!open[k - nx]) { g.moveTo(x0, y0); g.lineTo(x0 + s1, y0); } if (!open[k + nx]) { g.moveTo(x0, y0 + s1); g.lineTo(x0 + s1, y0 + s1); }
      if (!open[k - 1]) { g.moveTo(x0, y0); g.lineTo(x0, y0 + s1); } if (!open[k + 1]) { g.moveTo(x0 + s1, y0); g.lineTo(x0 + s1, y0 + s1); } }
    g.stroke();
    const [si, sj] = [Math.floor(S / nx), S % nx], [gi, gj] = [Math.floor(G / nx), G % nx];
    g.font = `italic ${Math.round(13 * r)}px ${SERIF()}`; g.textBaseline = "middle"; g.fillStyle = INK(); g.textAlign = "center";
    g.fillText("start", V.cx(sj), V.cy(si) + V.s); g.fillText("goal", V.cx(gj), V.cy(gi) - V.s);
    if (run.fed) cheese(g, V.cx(gj), V.cy(gi), V.s * .8);
    const pos = run.path[idx], prev = idx > 0 ? run.path[idx - 1] : -1, f = prev >= 0 ? Math.min(1, frac) : 1, a = prev >= 0 ? prev : pos;
    const ai = Math.floor(a / nx), aj = a % nx, bi = Math.floor(pos / nx), bj = pos % nx;
    rat(g, V.cx(aj) + (V.cx(bj) - V.cx(aj)) * f, V.cy(ai) + (V.cy(bi) - V.cy(ai)) * f, prev >= 0 ? Math.atan2(bi - ai, bj - aj) : -Math.PI / 2, V.s * .75);
    dayV.textContent = "day " + day;
    rd.innerHTML = `${run.fed ? "food in the goal box" : "no food"} · this run: <b>${run.path.length - 1}</b> steps, <b>${run.err}</b> wrong turns`;
    drawChart();
  }
  function drawChart() {
    const r = sizeFixed(ch, 210, 560), g = ch.getContext("2d"), w = ch.width, h = ch.height, pl = 58 * r, pr = 14 * r, pt = 16 * r, pb = 40 * r;
    g.clearRect(0, 0, w, h); g.strokeStyle = MUTED(); g.fillStyle = MUTED(); g.lineWidth = r; g.font = `${Math.round(14 * r)}px ${SERIF()}`;
    g.beginPath(); g.moveTo(pl, pt); g.lineTo(pl, h - pb); g.lineTo(w - pr, h - pb); g.stroke();
    const errors = runs.map(u => u.err), ymax = Math.max(4, ...errors) * 1.1, X = d => pl + (d - .5) / 16 * (w - pl - pr), Y = e => h - pb - e / ymax * (h - pt - pb);
    g.textAlign = "center"; g.textBaseline = "top"; for (const d of [1, 5, 10, 11, 16]) g.fillText(String(d), X(d), h - pb + 4 * r);
    g.fillText("day", (pl + w - pr) / 2, h - pb + 19 * r);
    g.save(); g.translate(16 * r, (pt + h - pb) / 2); g.rotate(-Math.PI / 2); g.textBaseline = "middle"; g.fillText("wrong turns", 0, 0); g.restore();
    g.textAlign = "right"; g.textBaseline = "middle"; for (let e = 0; e <= ymax; e += Math.max(1, Math.ceil(ymax / 4))) g.fillText(String(e), pl - 6 * r, Y(e));
    g.fillStyle = "rgba(242,201,76,.25)"; g.fillRect(X(10.5), pt, X(16.5) - X(10.5), h - pt - pb);
    g.fillStyle = MUTED(); g.textAlign = "left"; g.textBaseline = "top"; g.fillText("food from day 11", X(10.6), pt);
    g.strokeStyle = INK(); g.fillStyle = INK(); g.lineWidth = 2 * r; g.beginPath(); errors.forEach((e, i) => { const px = X(i + 1), py = Y(e); i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke();
    errors.forEach((e, i) => dot(g, X(i + 1), Y(e), 3.6 * r, i >= 10 ? "#b8901f" : INK()));
    dot(g, X(day), Y(errors[day - 1]), 7 * r, "rgba(0,0,0,0)", INK(), 1.6 * r);
    ch._X = X;
  }
  const daySl = document.getElementById("rat-day"), dayV = document.getElementById("rat-dayv");
  btn.addEventListener("click", () => { if (!running && day === DAYS && idx === runs[DAYS - 1].path.length - 1) setDay(1, false); running = !running; btn.textContent = running ? "pause" : "play"; });
  rst.addEventListener("click", reset);
  daySl.addEventListener("input", () => { running = false; btn.textContent = "play"; setDay(+daySl.value, true); });
  ch.addEventListener("click", e => { if (!ch._X) return; const b = ch.getBoundingClientRect(), x = (e.clientX - b.left) * DPR(); let best = 1, bd = 1e9;
    for (let d = 1; d <= DAYS; d++) { const dd = Math.abs(ch._X(d) - x); if (dd < bd) { bd = dd; best = d; } } running = false; btn.textContent = "play"; setDay(best, true); });
  let vis = false; onVisible(fig, v => vis = v);
  loop(dt => {
    if (!running || !vis) return;
    if (pause > 0) { pause -= dt; if (pause <= 0) setDay(day + 1, false); return; }
    const run = runs[day - 1], sp = run.fed ? 8 : Math.max(60, run.path.length / 4);   // a wandering day takes a few seconds; fed runs play in real time
    frac += dt * sp; while (frac >= 1 && idx < run.path.length - 1) { frac -= 1; idx++; }
    if (idx >= run.path.length - 1) { frac = 1; if (day < DAYS) pause = .8; else { running = false; btn.textContent = "play"; } }
    draw();
  });
  window.addEventListener("resize", draw); reset();
}

/* ------------------------------------------------------------ Figure 2: walkers and the kernel */
async function initSpread() {
  const fig = document.getElementById("fig-spread"); if (!fig) return;
  const M = await sixRooms(), cv = document.getElementById("sp-maze"), sl = document.getElementById("sp-t"), tv = document.getElementById("sp-tv"), btn = document.getElementById("sp-play");
  const KMAX = 56, TK = k => Math.round(Math.pow(2, k / 4));                       // slider positions: t = 2^(k/4), 1 .. 16384
  let src = M.cellAt(7, 21), snaps = null, s = 0, playing = false, walkers = [], wt = 0, vis = false, V = null;
  const NW = 160;
  function compute() {                                                             // p(. | src, t) at every slider position
    snaps = []; let v = new Float64Array(M.n), w = new Float64Array(M.n); v[src] = 1; let t = 0;
    for (let k = 0; k <= KMAX; k++) { const T = TK(k); while (t < T) { M.step(v, w); [v, w] = [w, v]; t++; } snaps.push(Float32Array.from(v)); }
  }
  function sampleWalkers(k) {                                                      // walkers drawn from the exact distribution
    const p = snaps[k], cum = new Float64Array(M.n); let a = 0; for (let x = 0; x < M.n; x++) { a += p[x]; cum[x] = a; }
    walkers = Array.from({ length: NW }, () => { const u = Math.random() * a; let lo = 0, hi = M.n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < u) lo = m + 1; else hi = m; } return { c: lo, jx: Math.random() - .5, jy: Math.random() - .5 }; });
    wt = TK(k);
  }
  function walk(steps) {
    for (const w of walkers) for (let i = 0; i < steps; i++) { const o = Math.floor(Math.random() * 9); const nb = M.nbr[w.c]; if (o < 8) { /* one of eight directions: allowed ones are nb, blocked ones stay */ if (o < nb.length) w.c = nb[o]; } }
  }
  function draw() {
    sizeCanvas(cv, M.ny / M.nx, 520); const r = DPR(), k = Math.round(s), p = snaps[Math.min(KMAX, k)]; let mx = 0; for (const v of p) mx = Math.max(mx, v);
    V = drawSix(cv, M, x => viridis(p[x] / mx));
    const g = cv.getContext("2d");
    for (const w of walkers) { const [i, j] = M.rc[w.c]; dot(g, V.cx(j) + w.jx * V.s * .8, V.cy(i) + w.jy * V.s * .8, 1.6 * r, "rgba(255,255,255,.9)"); }
    const [si, sj] = M.rc[src]; dot(g, V.cx(sj), V.cy(si), V.s * .45, "#fff", INK(), 1.3 * r);
    tv.textContent = "t = " + fmtT(TK(k));
  }
  function setK(k, resample) { s = k; sl.value = k; if (resample) sampleWalkers(Math.round(k)); draw(); }
  sl.addEventListener("input", () => { playing = false; btn.textContent = "play"; setK(+sl.value, true); });
  btn.addEventListener("click", () => { playing = !playing; if (playing && s >= KMAX) setK(0, true); btn.textContent = playing ? "pause" : "play"; });
  cv.addEventListener("click", e => { const b = cv.getBoundingClientRect(), r = DPR(); const [i, j] = V.at((e.clientX - b.left) * r, (e.clientY - b.top) * r); const c = M.cellAt(i, j); if (c < 0) return; src = c; compute(); setK(0, true); playing = true; btn.textContent = "pause"; });
  onVisible(fig, v => { vis = v; });
  loop(dt => {
    if (!vis || !playing) return;
    const ns = Math.min(KMAX, s + dt * 4.2), T = Math.round(Math.pow(2, ns / 4)); if (T > wt) { walk(T - wt); wt = T; }
    s = ns; sl.value = s; if (s >= KMAX) { playing = false; btn.textContent = "play"; } draw();
  });
  compute(); sampleWalkers(0); window.addEventListener("resize", draw); draw();
  let started = false; onVisible(fig, v => { if (v && !started && !CALM) { started = true; playing = true; btn.textContent = "pause"; } });
}

/* ------------------------------------------------------------ Figure 4: field area with the data */
async function initArea() {
  const fig = document.getElementById("fig-area"); if (!fig) return;
  const D = await gzJSON("gz-field"), cv = document.getElementById("ar-plot"), fv = document.getElementById("ar-field"), cap = document.getElementById("ar-read");
  const N = D.N, TS = D.ts, rnd = mulberry(3);
  const pts = []; D.scales.forEach((S, si) => {
    const sel = new Map(S.fields.map(f => [f.k, f]));
    S.areas.forEach((a, k) => pts.push({ si, t: S.t, a, jit: (rnd() - .5) * .5, f: sel.get(k) || null }));
  });
  let hover = pts.find(p => p.f && p.t === 32) || pts.find(p => p.f), PL = null;
  function med(a) { const b = a.slice().sort((x, y) => x - y), q = f => b[Math.min(b.length - 1, Math.floor(f * (b.length - 1) + .5))]; return [q(.25), q(.5), q(.75)]; }
  function drawPlot() {
    const r = sizeCanvas(cv, .68, 760), g = cv.getContext("2d"), w = cv.width, h = cv.height, pl = 52 * r, pr = 14 * r, pt = 12 * r, pb = 40 * r;
    const lx0 = Math.log2(3), lx1 = Math.log2(180), ly0 = Math.log2(2), ly1 = Math.log2(700);
    const X = t => pl + (Math.log2(t) - lx0) / (lx1 - lx0) * (w - pl - pr), Y = a => h - pb - (Math.log2(a) - ly0) / (ly1 - ly0) * (h - pt - pb);
    PL = { X, Y, r };
    g.clearRect(0, 0, w, h); g.strokeStyle = MUTED(); g.fillStyle = MUTED(); g.lineWidth = r; g.font = `${Math.round(12 * r)}px ${SERIF()}`;
    g.beginPath(); g.moveTo(pl, pt); g.lineTo(pl, h - pb); g.lineTo(w - pr, h - pb); g.stroke();
    g.textAlign = "center"; g.textBaseline = "top"; TS.forEach(t => g.fillText(String(t), X(t), h - pb + 5 * r));
    g.font = `italic ${Math.round(12 * r)}px ${SERIF()}`; g.fillText("horizon t (steps)", (pl + w - pr) / 2, h - pb + 21 * r);
    g.font = `${Math.round(12 * r)}px ${SERIF()}`; g.textAlign = "right"; g.textBaseline = "middle"; [4, 16, 64, 256].forEach(a => g.fillText(String(a), pl - 6 * r, Y(a)));
    g.save(); g.translate(13 * r, (pt + h - pb) / 2); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.fillText("field area (cells)", 0, 0); g.restore();
    // theory: (2 pi ln2 / 3) t
    g.setLineDash([4 * r, 4 * r]); g.strokeStyle = MUTED(); g.beginPath(); g.moveTo(X(3), Y(2 * Math.PI * Math.LN2 / 3 * 3)); g.lineTo(X(180), Y(2 * Math.PI * Math.LN2 / 3 * 180)); g.stroke(); g.setLineDash([]);
    // every cell
    for (const p of pts) { const x = X(p.t) + p.jit * 26 * r, y = Y(p.a); dot(g, x, y, 2.1 * r, "rgba(0,85,135,.35)"); p.x = x; p.y = y; }
    // median and quartiles
    g.strokeStyle = INK(); g.lineWidth = 1.6 * r;
    D.scales.forEach(S => { const [q1, m, q3] = med(S.areas), x = X(S.t) + 18 * r; g.beginPath(); g.moveTo(x, Y(q1)); g.lineTo(x, Y(q3)); g.stroke(); dot(g, x, Y(m), 3.4 * r, PAPER(), INK(), 1.6 * r); });
    if (hover) dot(g, hover.x, hover.y, 4.5 * r, "rgba(0,0,0,0)", INK(), 1.8 * r);
  }
  function drawField() {
    const r = sizeCanvas(fv, 1, 420), g = fv.getContext("2d"), w = fv.width, s = w / N; g.clearRect(0, 0, w, w);
    g.fillStyle = viridis(0); g.fillRect(0, 0, w, w);
    if (!hover || !hover.f) return;
    const f = hover.f, px = b64bytes(f.b64);
    for (let i = 0; i < f.h; i++) for (let j = 0; j < f.w; j++) { const v = px[i * f.w + j] / 255; if (v > 0.004) { g.fillStyle = viridis(v); g.fillRect((f.j0 + j) * s, (f.i0 + i) * s, s + .5, s + .5); } }
    // half-maximum outline
    g.strokeStyle = "#fff"; g.lineWidth = 1.2 * r; g.beginPath();
    const at = (i, j) => (i >= 0 && j >= 0 && i < f.h && j < f.w) ? px[i * f.w + j] / 255 : 0;
    for (let i = 0; i < f.h; i++) for (let j = 0; j < f.w; j++) { if (at(i, j) <= .5) continue;
      const X0 = (f.j0 + j) * s, Y0 = (f.i0 + i) * s;
      if (at(i - 1, j) <= .5) { g.moveTo(X0, Y0); g.lineTo(X0 + s, Y0); } if (at(i + 1, j) <= .5) { g.moveTo(X0, Y0 + s); g.lineTo(X0 + s, Y0 + s); }
      if (at(i, j - 1) <= .5) { g.moveTo(X0, Y0); g.lineTo(X0, Y0 + s); } if (at(i, j + 1) <= .5) { g.moveTo(X0 + s, Y0); g.lineTo(X0 + s, Y0 + s); } }
    g.stroke();
    cap.innerHTML = `one cell at <i>t</i> = ${hover.t}: <b>${hover.a}</b> grid cells above half of its peak (white outline)`;
  }
  cv.addEventListener("pointermove", e => {
    const b = cv.getBoundingClientRect(), r = DPR(), x = (e.clientX - b.left) * r, y = (e.clientY - b.top) * r; let best = null, bd = (14 * r) ** 2;
    for (const p of pts) if (p.f) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p; } }
    if (best && best !== hover) { hover = best; drawPlot(); drawField(); }
  });
  const draw = () => { drawPlot(); drawField(); }; window.addEventListener("resize", draw); draw();
}

/* ------------------------------------------------------------ Figure 5: the map at each scale (MDS) */
async function initMDS() {
  const fig = document.getElementById("fig-mds"); if (!fig) return;
  const M = await sixRooms(), cm = document.getElementById("md-maze"), cp = document.getElementById("md-map"), sl = document.getElementById("md-t"), tv = document.getElementById("md-tv"), btn = document.getElementById("md-play");
  const F = M.mds_t.length, sc = M.mds_scale / 32767;
  // colour: distance along the maze, from the far side of the top-middle room
  const D0 = M.bfs(M.cellAt(6, 15)); const dmax = Math.max(...D0); let colour = "along";
  const roomOf = k => { const [i, j] = M.rc[k]; return (i > 12 ? 3 : 0) + (j > 28 ? 2 : j > 14 ? 1 : 0); };
  const col = k => colour === "along" ? viridis(D0[k] / dmax) : REGION[[1, 0, 5, 2, 3, 4][roomOf(k)]];
  let s = 0, hover = -1, playing = false, vis = false, V = null, P = [];
  const sel = Math.round(s);
  function frame() { const i = Math.min(F - 2, Math.floor(s)), f = s - i, out = new Array(M.n);
    for (let k = 0; k < M.n; k++) { const a = (i * M.n + k) * 2, b = ((i + 1) * M.n + k) * 2; out[k] = [(M.mds[a] + (M.mds[b] - M.mds[a]) * f) * sc, (M.mds[a + 1] + (M.mds[b + 1] - M.mds[a + 1]) * f) * sc]; }
    return out; }
  function draw() {
    sizeCanvas(cm, M.ny / M.nx); V = drawSix(cm, M, k => col(k));
    const gm = cm.getContext("2d"), r = DPR();
    if (hover >= 0) { const [i, j] = M.rc[hover]; gm.lineWidth = 2 * r; gm.strokeStyle = INK(); gm.strokeRect(V.X(j) - V.s, V.Y(i) - V.s, 3 * V.s, 3 * V.s); }
    sizeCanvas(cp, .62); const g = cp.getContext("2d"), w = cp.width, h = cp.height; g.clearRect(0, 0, w, h);
    const Z = frame(); let mx = 1e-9, my = 1e-9; for (const [x, y] of Z) { mx = Math.max(mx, Math.abs(x)); my = Math.max(my, Math.abs(y)); }
    const k = Math.min(w * .46 / mx, h * .44 / my);                                // each frame rescaled to fill the panel
    P = Z.map(([x, y]) => [w / 2 + x * k, h / 2 - y * k]);
    for (let q = 0; q < M.n; q++) dot(g, P[q][0], P[q][1], 2.2 * r, col(q));
    if (hover >= 0) dot(g, P[hover][0], P[hover][1], 6 * r, "rgba(0,0,0,0)", INK(), 1.8 * r);
    const t = Math.round(Math.pow(2, Math.log2(M.mds_t[Math.floor(s)]) + (s - Math.floor(s)) * (Math.log2(M.mds_t[Math.min(F - 1, Math.floor(s) + 1)]) - Math.log2(M.mds_t[Math.floor(s)]))));
    tv.textContent = "t = " + fmtT(t);
  }
  sl.max = F - 1;
  sl.addEventListener("input", () => { s = +sl.value; playing = false; btn.textContent = "play"; draw(); });
  btn.addEventListener("click", () => { playing = !playing; if (playing && s >= F - 1) s = 0; btn.textContent = playing ? "pause" : "play"; });
  seg(fig, "colour", v => { colour = v; draw(); });
  cp.addEventListener("pointermove", e => { const b = cp.getBoundingClientRect(), r = DPR(), x = (e.clientX - b.left) * r, y = (e.clientY - b.top) * r; let best = -1, bd = (9 * r) ** 2;
    P.forEach((p, q) => { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; best = q; } }); if (best !== hover) { hover = best; draw(); } });
  cm.addEventListener("pointermove", e => { const b = cm.getBoundingClientRect(), r = DPR(); const [i, j] = V.at((e.clientX - b.left) * r, (e.clientY - b.top) * r); const c = M.cellAt(i, j); if (c !== hover) { hover = c; draw(); } });
  [cm, cp].forEach(c => c.addEventListener("pointerleave", e => { if (e.pointerType === "touch") return; hover = -1; draw(); }));
  let started = false; onVisible(fig, v => { vis = v; if (v && !started && !CALM) { started = true; playing = true; btn.textContent = "pause"; } });
  loop(dt => { if (!vis || !playing) return; s = Math.min(F - 1, s + dt * 2.2); sl.value = s; if (s >= F - 1) { playing = false; btn.textContent = "play"; } draw(); });
  window.addEventListener("resize", draw); draw();
}

/* ------------------------------------------------------------ Figure 8: planning on the exact maps */
async function initPlanExact() {
  const fig = document.getElementById("fig-plan6"); if (!fig) return;
  const M = await sixRooms(), cv = document.getElementById("p6-maze"), st = document.getElementById("p6-strip"), rd = document.getElementById("p6-read");
  const T = M.scales.length;
  let start = M.cellAt(4, 25), goal = M.cellAt(4, 32), next = "start", path = [], picks = [], shown = 0, scrub = -1, vis = false, V = null, Q = null, ok = false;
  function qTable(y) {                     // q(y | x, t) for every x and the 15 scales, from p(. | y, t) and the return probabilities
    const out = []; let v = new Float64Array(M.n), w = new Float64Array(M.n); v[y] = 1; let t = 0;
    for (let k = 0; k < T; k++) { const tt = M.scales[k]; while (t < tt) { M.step(v, w); [v, w] = [w, v]; t++; }
      const q = new Float64Array(M.n), ly = M.ld[k * M.n + y]; for (let x = 0; x < M.n; x++) q[x] = v[x] / Math.exp(.5 * (M.ld[k * M.n + x] + ly)); out.push(q); }
    return out;
  }
  function plan() {
    Q = qTable(goal); let x = start; path = [x]; picks = [];
    while (x !== goal && path.length < 3000) { let best = -Infinity, bx = x, bk = 0;
      for (let k = 0; k < T; k++) for (const z of M.nbr[x]) { const gain = Q[k][z] - Q[k][x]; if (gain > best) { best = gain; bx = z; bk = k; } }
      x = bx; path.push(x); picks.push(bk); }
    ok = x === goal; shown = CALM ? path.length - 1 : 0; scrub = -1;
  }
  const cur = () => scrub >= 0 ? scrub : Math.min(shown, path.length - 1);
  function draw() {
    sizeCanvas(cv, M.ny / M.nx, 560); const r = DPR(), i = cur(), idle = scrub < 0 && shown >= path.length - 1;
    const k = picks.length ? picks[Math.min(i, picks.length - 1)] : T - 1, q = Q[k]; let mx = 0; for (const v of q) mx = Math.max(mx, v);
    V = drawSix(cv, M, x => viridis(q[x] / mx)); const g = cv.getContext("2d");
    if (path.length > 1) { g.lineJoin = "round"; g.lineCap = "round"; g.beginPath(); for (let j = 0; j <= i; j++) { const [a, b] = M.rc[path[j]]; g.lineTo(V.cx(b), V.cy(a)); }
      g.strokeStyle = "rgba(22,21,19,.5)"; g.lineWidth = V.s * .5; g.stroke(); g.strokeStyle = "#fff"; g.lineWidth = V.s * .28; g.stroke(); }
    const [si, sj] = M.rc[start], [gi, gj] = M.rc[goal]; dot(g, V.cx(sj), V.cy(si), V.s * .5, "#fff", INK(), 1.3 * r); star(g, V.cx(gj), V.cy(gi), V.s * .9, "#fff", INK(), 1.3 * r);
    if (!idle && i > 0) { const [a, b] = M.rc[path[i]]; dot(g, V.cx(b), V.cy(a), V.s * .4, INK()); }
    g.font = `italic ${Math.round(13 * r)}px ${SERIF()}`; g.textBaseline = "top"; const txt = "colour: q(goal | x, t) at t = " + fmtT(M.scales[k]); const tw = g.measureText(txt).width;
    g.fillStyle = "rgba(255,253,246,.88)"; g.fillRect(V.ox + 4 * r, V.oy + 3 * r, tw + 10 * r, 18 * r); g.fillStyle = INK(); g.fillText(txt, V.ox + 9 * r, V.oy + 5 * r);
    drawStrip(); const D = M.bfs(start)[goal];
    rd.innerHTML = next === "goal" ? "start placed · next click places the goal"
      : (ok ? `reached the goal in <b>${path.length - 1}</b> steps; the shortest route has <b>${D}</b>` : `no route found`) + ` <span style="opacity:.75">· next click places the ${next}</span>`;
  }
  function drawStrip() {
    const r = sizeFixed(st, 84, 560), g = st.getContext("2d"), w = st.width, h = st.height, pl = 46 * r, pr = 10 * r, pt = 8 * r, pb = 20 * r;
    g.clearRect(0, 0, w, h); g.font = `${Math.round(11 * r)}px ${SERIF()}`; g.fillStyle = MUTED(); g.strokeStyle = MUTED(); g.lineWidth = r;
    const Y = k => pt + (1 - k / (T - 1)) * (h - pt - pb), N = Math.max(1, picks.length), X = j => pl + j / N * (w - pl - pr);
    g.beginPath(); g.moveTo(pl, pt); g.lineTo(pl, h - pb); g.lineTo(w - pr, h - pb); g.stroke();
    g.textAlign = "right"; g.textBaseline = "middle"; for (const k of [0, 6, 12]) g.fillText(fmtT(M.scales[k]), pl - 5 * r, Y(k));
    g.save(); g.font = `italic ${Math.round(12 * r)}px ${SERIF()}`; g.textAlign = "left"; g.fillText("t", 6 * r, (h - pb) / 2); g.restore();
    g.textAlign = "right"; g.textBaseline = "top"; g.fillText("step " + picks.length, w - pr, h - pb + 4 * r);
    const up = Math.min(cur(), picks.length); g.strokeStyle = INK(); g.lineWidth = 1.4 * r; g.beginPath();
    for (let j = 0; j < up; j++) { const y = Y(picks[j]); j ? g.lineTo(X(j), y) : g.moveTo(X(j), y); g.lineTo(X(j + 1), y); } g.stroke();
    if (scrub >= 0) { g.strokeStyle = MUTED(); g.beginPath(); g.moveTo(X(scrub), pt); g.lineTo(X(scrub), h - pb); g.stroke(); }
    st._geo = { pl, pr, N };
  }
  cv.addEventListener("click", e => { const b = cv.getBoundingClientRect(), r = DPR(); const [i, j] = V.at((e.clientX - b.left) * r, (e.clientY - b.top) * r); const c = M.cellAt(i, j); if (c < 0) return;
    if (next === "start") { start = c; next = "goal"; path = [c]; picks = []; draw(); } else { goal = c; next = "start"; plan(); draw(); } });
  st.addEventListener("pointermove", e => { if (!picks.length) return; const b = st.getBoundingClientRect(), r = DPR(), G = st._geo; const j = Math.round(((e.clientX - b.left) * r - G.pl) / (st.width - G.pl - G.pr) * G.N); scrub = Math.max(0, Math.min(path.length - 1, j)); shown = path.length - 1; draw(); });
  st.addEventListener("pointerleave", () => { scrub = -1; draw(); });
  onVisible(fig, v => vis = v);
  loop(dt => { if (vis && scrub < 0 && shown < path.length - 1) { shown = Math.min(path.length - 1, shown + Math.max(1, Math.round(dt * 22))); draw(); } });
  plan(); window.addEventListener("resize", draw); draw();
}

/* ------------------------------------------------------------ Figure 11: 3D map (learned) */
async function initMap3D() {
  const fig = document.getElementById("fig-map3d"); if (!fig) return;
  const D = await gzJSON("gz-tsne3d");
  const TAUS = [1, 4, 16, 64, 256, 1024, 4096], RC = D.region_colors;
  const cm = document.getElementById("m3-maze"), c3 = document.getElementById("m3"), sl = document.getElementById("m3-t"), tv = document.getElementById("m3-tv");
  const play = document.getElementById("m3-play"), spinB = document.getElementById("m3-spin");
  let maze = "large", s = 0, yaw = -0.7, pitch = 0.5, hover = -1, playing = false, spin = !CALM, drag = null, visible = false, proj = [], L = null;
  const M = () => D.mazes[maze];
  function grid(xy) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of xy) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } return { x0: x0 - 1.5, y1: y1 + 1.5, w: x1 - x0 + 3, h: y1 - y0 + 3 }; }
  function lay(c, g) { const W = c.width, H = c.height, s = Math.min(W / g.w, H / g.h); return { s, ox: (W - g.w * s) / 2, oy: (H - g.h * s) / 2, X: x => (W - g.w * s) / 2 + (x - g.x0) * s, Y: y => (H - g.h * s) / 2 + (g.y1 - y) * s }; }
  function points() { const m = M(), i = Math.min(5, Math.floor(s)), f = s - i, A = m.tau[TAUS[i]], B = m.tau[TAUS[i + 1]];
    return A.map((a, k) => { const b = B[k]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }); }
  function drawMaze() {
    const m = M(), g = grid(m.xy); sizeCanvas(cm, g.h / g.w); L = lay(cm, g);
    const c = cm.getContext("2d"); c.clearRect(0, 0, cm.width, cm.height); c.fillStyle = WALL; c.fillRect(L.ox, L.oy, g.w * L.s, g.h * L.s);
    m.xy.forEach((p, k) => { c.fillStyle = RC[m.region[k]]; c.globalAlpha = hover < 0 || hover === k ? 1 : .55; c.fillRect(L.X(p[0] - .5), L.Y(p[1] + .5), L.s + .6, L.s + .6); });
    c.globalAlpha = 1; if (hover >= 0) { const p = m.xy[hover]; c.lineWidth = 2 * DPR(); c.strokeStyle = INK(); c.strokeRect(L.X(p[0] - .5) - L.s, L.Y(p[1] + .5) - L.s, 3 * L.s, 3 * L.s); }
  }
  function draw3() {
    sizeCanvas(c3, 1); const c = c3.getContext("2d"), W = c3.width, H = c3.height, P = points(), m = M(), r = DPR();
    let R = 0; for (const p of P) R = Math.max(R, Math.hypot(p[0], p[1], p[2]));
    const sc = Math.min(W, H) * .47 / R, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    proj = P.map((p, k) => { const x = p[0] * cy - p[1] * sy, y = p[0] * sy + p[1] * cy, z = p[2]; return [W / 2 + x * sc, H / 2 - (y * sp + z * cp) * sc, y * cp - z * sp, k]; });
    c.clearRect(0, 0, W, H); c.strokeStyle = RULE(); c.lineWidth = r; c.beginPath();
    for (let i = 0; i <= 64; i++) { const a = i / 64 * 2 * Math.PI, x = Math.cos(a) * R, y = Math.sin(a) * R; c.lineTo(W / 2 + (x * cy - y * sy) * sc, H / 2 - ((x * sy + y * cy) * sp) * sc); } c.stroke();
    const order = proj.slice().sort((a, b) => b[2] - a[2]), rad = (maze === "large" ? 2.6 : 2.1) * r;
    for (const q of order) { c.beginPath(); c.arc(q[0], q[1], rad, 0, 7); c.fillStyle = RC[m.region[q[3]]]; c.globalAlpha = hover < 0 ? .95 : (q[3] === hover ? 1 : .3); c.fill(); }
    c.globalAlpha = 1; if (hover >= 0) { const q = proj[hover]; c.beginPath(); c.arc(q[0], q[1], rad * 2.8, 0, 7); c.lineWidth = 2 * r; c.strokeStyle = INK(); c.stroke(); }
  }
  function label() { tv.textContent = "t = " + (Math.abs(s - Math.round(s)) < 1e-6 ? TAUS[Math.round(s)] : Math.round(Math.pow(4, s))); }
  function draw() { label(); drawMaze(); draw3(); }
  seg(fig, "maze", v => { maze = v; hover = -1; draw(); });
  sl.addEventListener("input", () => { s = +sl.value; if (Math.abs(s - Math.round(s)) < .05) s = Math.round(s); draw(); });
  play.addEventListener("click", () => { playing = !playing; if (playing && s >= 6) s = 0; play.textContent = playing ? "pause" : "play"; });
  spinB.addEventListener("click", () => { spin = !spin; spinB.textContent = spin ? "rotating" : "still"; spinB.setAttribute("aria-pressed", spin); });
  if (CALM) { spinB.textContent = "still"; spinB.setAttribute("aria-pressed", false); }
  c3.addEventListener("pointerdown", e => { drag = [e.clientX, e.clientY]; c3.setPointerCapture(e.pointerId); c3.style.cursor = "grabbing"; });
  c3.addEventListener("pointerup", () => { drag = null; c3.style.cursor = "grab"; });
  c3.addEventListener("pointermove", e => { const b = c3.getBoundingClientRect(), r = DPR();
    if (drag) { yaw += (e.clientX - drag[0]) * .01; pitch = Math.max(-1.4, Math.min(1.4, pitch - (e.clientY - drag[1]) * .01)); drag = [e.clientX, e.clientY]; draw3(); return; }
    const x = (e.clientX - b.left) * r, y = (e.clientY - b.top) * r; let best = -1, bd = (10 * r) ** 2;
    for (const q of proj) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < bd) { bd = d; best = q[3]; } } if (best !== hover) { hover = best; draw(); } });
  c3.addEventListener("pointerleave", () => { if (!drag && hover >= 0) { hover = -1; draw(); } });
  cm.addEventListener("pointermove", e => { const b = cm.getBoundingClientRect(), r = DPR(), x = (e.clientX - b.left) * r, y = (e.clientY - b.top) * r, xy = M().xy; let k = -1;
    for (let q = 0; q < xy.length; q++) { const X = L.X(xy[q][0] - .5), Y = L.Y(xy[q][1] + .5); if (x >= X && x < X + L.s && y >= Y && y < Y + L.s) { k = q; break; } } if (k !== hover) { hover = k; draw(); } });
  cm.addEventListener("pointerleave", e => { if (e.pointerType === "touch") return; hover = -1; draw(); });
  onVisible(fig, v => visible = v);
  loop(dt => { if (!visible) return; let ch = false; if (spin && !drag) { yaw += dt * .22; ch = true; }
    if (playing) { s = Math.min(6, s + dt * .4); sl.value = s; if (s >= 6) { playing = false; play.textContent = "play"; } label(); drawMaze(); }
    if (ch || playing) draw3(); });
  window.addEventListener("resize", draw); draw();
}

/* ------------------------------------------------------------ Figure 10: planning with the trained models (continuous protocol) */
function initPlanner() {
  const fig = document.getElementById("fig-planner"); if (!fig) return;
  const RAW = JSON.parse(document.getElementById("data-kernel").textContent);
  const cv = document.getElementById("pl-maze"), st = document.getElementById("pl-strip"), rd = document.getElementById("pl-read");
  const tmaxS = document.getElementById("pl-tmax"), tmaxV = document.getElementById("pl-tmax-v");
  const MZ = {}; let maze = "large", rule = "gp", show = "learned", start = null, goal = null, next = "start";
  let path = [], picks = [], ok = false, simSteps = 0, shown = 0, scrub = -1, L = null, visible = false, busy = false;
  const userTmax = { large: null, giant: null };
  // the paper's protocol: 36 headings, 15 steps of 0.2 (radius 3), keep candidates that travel >= 90%, no heading within 45 deg of reversing,
  // execute 15 steps, success inside the one-unit goal disk, 5000-step budget, bilinear interpolation between cells
  const NH = 36, STEP = 0.2, BLOCK = 15, RADIUS = 3, BUDGET = 5000, MARGIN = 0.1;
  const DIRS = Array.from({ length: NH }, (_, k) => [Math.cos(2 * Math.PI * k / NH), Math.sin(2 * Math.PI * k / NH)]);
  function grid(xy) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of xy) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } return { x0: x0 - 1.5, y1: y1 + 1.5, w: x1 - x0 + 3, h: y1 - y0 + 3 }; }
  function lay(c, g) { const W = c.width, H = c.height, s = Math.min(W / g.w, H / g.h); const ox = (W - g.w * s) / 2, oy = (H - g.h * s) / 2;
    return { s, ox, oy, X: x => ox + (x - g.x0) * s, Y: y => oy + (g.y1 - y) * s, inv: (px, py) => [g.x0 + (px - ox) / s, g.y1 - (py - oy) / s] }; }
  async function load(name) {
    if (MZ[name]) return MZ[name];
    const r = RAW[name], q = await gunzip(b64bytes(r.h_gz_b64)), T = r.taus.length, n = r.n, d = r.d;
    const adj = r.king.map((row, x) => row.filter(v => v >= 0 && v !== x));
    let ix0 = 1e9, iy0 = 1e9, ix1 = -1e9, iy1 = -1e9; for (const [x, y] of r.xy) { ix0 = Math.min(ix0, Math.floor(x)); iy0 = Math.min(iy0, Math.floor(y)); ix1 = Math.max(ix1, Math.floor(x)); iy1 = Math.max(iy1, Math.floor(y)); }
    const GX = ix1 - ix0 + 1, GY = iy1 - iy0 + 1, cell = new Int32Array(GX * GY).fill(-1); r.xy.forEach(([x, y], k) => cell[(Math.floor(x) - ix0) * GY + Math.floor(y) - iy0] = k);
    const cellAt = (i, j) => (i < 0 || j < 0 || i >= GX || j >= GY) ? -1 : cell[i * GY + j];
    return MZ[name] = { ...r, q, T, n, d, adj, grid: grid(r.xy), ix0, iy0, cellAt, cacheG: null, cacheGoal: -1, exact: null, exactGoal: -1 };
  }
  const cellOf = (m, p) => m.cellAt(Math.floor(p[0]) - m.ix0, Math.floor(p[1]) - m.iy0);
  function free(m, p) { for (const dx of [-MARGIN, MARGIN]) for (const dy of [-MARGIN, MARGIN]) if (m.cellAt(Math.floor(p[0] + dx) - m.ix0, Math.floor(p[1] + dy) - m.iy0) < 0) return false; return true; }
  function roll(m, p, a, steps) {           // 0.2-unit steps that slide along walls (stand-in for the simulator and the learned local model)
    let x = p[0], y = p[1];
    for (let k = 0; k < steps; k++) { const qx = x + STEP * a[0], qy = y + STEP * a[1];
      if (free(m, [qx, qy])) { x = qx; y = qy; } else if (free(m, [qx, y])) x = qx; else if (free(m, [x, qy])) y = qy; }
    return [x, y];
  }
  function Gtable(m, g) {
    if (m.cacheGoal === g) return m.cacheG; const { q, T, n, d } = m, out = [];
    for (let t = 0; t < T; t++) { const base = t * n * d, gb = base + g * d, k = (m.hmax[t] / 255) ** 2, a = m.scale[t] * k, b = m.bias[t], G = new Float64Array(n);
      for (let x = 0; x < n; x++) { const xb = base + x * d; let s = 0; for (let j = 0; j < d; j++) s += q[xb + j] * q[gb + j]; G[x] = a * s + b; } out.push(G); }
    m.cacheG = out; m.cacheGoal = g; return out;
  }
  function interp(m, G, K, p) {             // bilinear interpolation of the cell values, over free cells
    const u = p[0] - .5, v = p[1] - .5, i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0, out = new Float64Array(K); let den = 0;
    for (const [di, wu] of [[0, 1 - fu], [1, fu]]) for (const [dj, wv] of [[0, 1 - fv], [1, fv]]) {
      const c = m.cellAt(i0 + di - m.ix0, j0 + dj - m.iy0), w = wu * wv; if (c < 0 || w <= 0) continue; den += w; for (let t = 0; t < K; t++) out[t] += w * G[t][c]; }
    for (let t = 0; t < K; t++) out[t] /= Math.max(den, 1e-12); return out;
  }
  function exactTable(m, g) {
    if (m.exactGoal === g) return m.exact; const n = m.n; let v = new Float64Array(n), w = new Float64Array(n); v[g] = 1; const out = []; let t = 0;
    for (let k = 0; k < m.T; k++) { while (t < m.taus[k]) { for (let x = 0; x < n; x++) { const nb = m.adj[x]; let s = (9 - nb.length) * v[x]; for (const y of nb) s += v[y]; w[x] = s / 9; } [v, w] = [w, v]; t++; } out.push(Float64Array.from(v)); }
    m.exact = out; m.exactGoal = g; return out;
  }
  const tmaxIndex = () => +tmaxS.value;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function plan(m) {
    const K = tmaxIndex() + 1, G = Gtable(m, cellOf(m, goal)); let p = start.slice(), prev = null; path = [p]; picks = []; simSteps = 0; ok = false;
    while (simSteps < BUDGET) {
      if (dist(p, goal) <= 1) { ok = true; break; }
      const ex = interp(m, G, K, p).map(Math.exp); let best = -Infinity, ba = null, bt = 0;
      for (const a of DIRS) {
        if (prev && -(a[0] * prev[0] + a[1] * prev[1]) > Math.SQRT1_2 - 1e-9) continue;          // back cone
        const qp = roll(m, p, a, BLOCK); if (dist(qp, p) < 0.9 * RADIUS) continue;                 // reachability
        const e = interp(m, G, K, qp).map(Math.exp);
        if (rule === "gp") { for (let t = 0; t < K; t++) if (e[t] - ex[t] > best) { best = e[t] - ex[t]; ba = a; bt = t; } }
        else { let s = 0, top = -Infinity, tt = 0; for (let t = 0; t < K; t++) { s += e[t]; if (e[t] > top) { top = e[t]; tt = t; } } if (s > best) { best = s; ba = a; bt = tt; } }
      }
      if (!ba) { let far = -1; for (const a of DIRS) { const d = dist(roll(m, p, a, BLOCK), p); if (d > far) { far = d; ba = a; } } }
      for (let k = 0; k < BLOCK; k++) { p = roll(m, p, ba, 1); simSteps++; if (dist(p, goal) <= 1) break; }   // execute the block
      prev = ba; path.push(p); picks.push(bt);
    }
    if (dist(p, goal) <= 1) ok = true;
  }
  function heat(m, t) {
    const g = cellOf(m, goal);
    if (show === "exact") { const P = exactTable(m, g)[t]; let mx = 0; for (const v of P) mx = Math.max(mx, v); return Array.from(P, v => v / mx); }
    const G = Gtable(m, g)[t]; let mx = -Infinity; for (const v of G) mx = Math.max(mx, v); return Array.from(G, v => Math.exp(v - mx));
  }
  function modeOf(a) { const c = {}; let b = a[0]; for (const v of a) { c[v] = (c[v] || 0) + 1; if (c[v] > c[b]) b = v; } return b; }
  const currentStep = () => scrub >= 0 ? scrub : Math.min(shown, path.length - 1);
  function drawMaze(m) {
    const g = m.grid; sizeCanvas(cv, g.h / g.w, 520); L = lay(cv, g); const c = cv.getContext("2d"), r = DPR(); c.clearRect(0, 0, cv.width, cv.height);
    c.fillStyle = WALL; c.fillRect(L.ox, L.oy, g.w * L.s, g.h * L.s);
    const i = currentStep(), idle = scrub < 0 && shown >= path.length - 1;
    const t = goal && picks.length ? (idle ? modeOf(picks) : picks[Math.max(0, Math.min(i, picks.length - 1))]) : (goal ? tmaxIndex() : -1);
    const H = goal ? heat(m, t) : null;
    m.xy.forEach((p, k) => { c.fillStyle = H ? viridis(H[k]) : viridis(0); c.fillRect(L.X(p[0] - .5), L.Y(p[1] + .5), L.s + .6, L.s + .6); });
    if (goal) { c.beginPath(); c.arc(L.X(goal[0]), L.Y(goal[1]), L.s * 1, 0, 7); c.strokeStyle = "rgba(255,255,255,.8)"; c.setLineDash([3 * r, 3 * r]); c.lineWidth = 1.2 * r; c.stroke(); c.setLineDash([]); }
    if (path.length > 1) { c.lineJoin = "round"; c.lineCap = "round"; c.beginPath(); for (let j = 0; j <= i; j++) c.lineTo(L.X(path[j][0]), L.Y(path[j][1]));
      c.strokeStyle = "rgba(22,21,19,.55)"; c.lineWidth = Math.max(3.2 * r, L.s * .42); c.stroke(); c.strokeStyle = "#fff"; c.lineWidth = Math.max(1.8 * r, L.s * .24); c.stroke();
      for (let j = 1; j < i; j++) dot(c, L.X(path[j][0]), L.Y(path[j][1]), Math.max(1.6 * r, L.s * .13), "#fff"); }
    const R = Math.max(4 * r, L.s * .55);
    if (start) dot(c, L.X(start[0]), L.Y(start[1]), R * .7, "#fff", INK(), 1.3 * r);
    if (goal) star(c, L.X(goal[0]), L.Y(goal[1]), R * 1.25, "#fff", INK(), 1.3 * r);
    if (path.length > 1 && i > 0 && i < path.length - 1) dot(c, L.X(path[i][0]), L.Y(path[i][1]), R * .55, INK());
    if (goal) { c.font = `italic ${Math.round(13 * r)}px ${SERIF()}`; c.textBaseline = "top";
      const txt = "t = " + m.taus[t] + (show === "exact" ? "  (exact walk)" : "  (learned)") + (idle && picks.length ? ", the horizon used most" : "");
      const w = c.measureText(txt).width; c.fillStyle = "rgba(255,253,246,.88)"; c.fillRect(L.ox + 4 * r, L.oy + 3 * r, w + 10 * r, 18 * r); c.fillStyle = INK(); c.fillText(txt, L.ox + 9 * r, L.oy + 5 * r); }
  }
  function drawStrip(m) {
    const r = sizeFixed(st, 84, 520), c = st.getContext("2d"), w = st.width, h = st.height, pl = 46 * r, pr = 10 * r, pt = 8 * r, pb = 20 * r;
    c.clearRect(0, 0, w, h); c.font = `${Math.round(11 * r)}px ${SERIF()}`; c.fillStyle = MUTED(); c.strokeStyle = MUTED(); c.lineWidth = r;
    const T = m.T - 1, yOf = t => pt + (1 - t / T) * (h - pt - pb), N = Math.max(1, picks.length), xOf = j => pl + j / N * (w - pl - pr);
    c.beginPath(); c.moveTo(pl, pt); c.lineTo(pl, h - pb); c.lineTo(w - pr, h - pb); c.stroke();
    c.textAlign = "right"; c.textBaseline = "middle"; for (const t of [0, Math.round(T / 2), T]) c.fillText(String(m.taus[t]), pl - 5 * r, yOf(t));
    c.save(); c.font = `italic ${Math.round(12 * r)}px ${SERIF()}`; c.textAlign = "left"; c.fillText("t", 6 * r, (h - pb) / 2); c.restore();
    c.textAlign = "right"; c.textBaseline = "top"; c.fillText("decision " + picks.length, w - pr, h - pb + 4 * r);
    c.setLineDash([2 * r, 3 * r]); c.strokeStyle = RULE(); c.beginPath(); c.moveTo(pl, yOf(tmaxIndex())); c.lineTo(w - pr, yOf(tmaxIndex())); c.stroke(); c.setLineDash([]);
    if (!picks.length) return; const upto = Math.min(currentStep(), picks.length);
    c.strokeStyle = INK(); c.lineWidth = 1.4 * r; c.beginPath(); for (let j = 0; j < upto; j++) { const y = yOf(picks[j]); j ? c.lineTo(xOf(j), y) : c.moveTo(xOf(j), y); c.lineTo(xOf(j + 1), y); } c.stroke();
    if (scrub >= 0) { c.strokeStyle = MUTED(); c.beginPath(); c.moveTo(xOf(scrub), pt); c.lineTo(xOf(scrub), h - pb); c.stroke(); }
    st._geo = { pl, pr, N };
  }
  function readout() {
    if (busy) return; if (!goal || !start) { rd.innerHTML = "click the maze to place the " + next; return; }
    if (next === "goal") { rd.innerHTML = "start placed · next click places the goal"; return; }
    let len = 0; for (let j = 1; j < path.length; j++) len += dist(path[j], path[j - 1]);
    rd.innerHTML = (ok ? `reached the goal disk in <b>${simSteps}</b> simulator steps (${picks.length} decisions, path ${len.toFixed(0)} units)` : `did not reach the goal within ${BUDGET} simulator steps`) + ` <span style="opacity:.75">· next click places the ${next}</span>`;
  }
  function redraw() { const m = MZ[maze]; if (!m) return; drawMaze(m); drawStrip(m); readout(); }
  function replan(animate) { const m = MZ[maze]; if (!m || !start || !goal) { redraw(); return; } plan(m); scrub = -1; shown = animate && !CALM ? 0 : path.length - 1; redraw(); }
  const setTmaxLabel = () => { tmaxV.textContent = "t = " + RAW[maze].taus[+tmaxS.value]; };
  async function switchMaze(name) { busy = true; rd.textContent = "loading the trained model…"; maze = name; const m = await load(name); busy = false;
    tmaxS.max = m.T - 1; tmaxS.value = userTmax[name] ?? m.taus.indexOf(m.tau_max); setTmaxLabel();
    const [a, b] = m.default_pair; start = m.xy[a].slice(); goal = m.xy[b].slice(); next = "start"; replan(visible); }
  seg(fig, "maze", v => switchMaze(v)); seg(fig, "rule", v => { rule = v; replan(true); }); seg(fig, "show", v => { show = v; redraw(); });
  tmaxS.addEventListener("input", () => { userTmax[maze] = +tmaxS.value; setTmaxLabel(); replan(false); });
  cv.addEventListener("click", e => { const m = MZ[maze]; if (!m) return; const b = cv.getBoundingClientRect(), r = DPR(); const p = L.inv((e.clientX - b.left) * r, (e.clientY - b.top) * r);
    if (!free(m, p)) return;
    if (next === "start") { start = p; path = [p]; picks = []; next = "goal"; scrub = -1; redraw(); } else { goal = p; next = "start"; replan(true); } });
  st.addEventListener("pointermove", e => { if (!picks.length || !st._geo) return; const b = st.getBoundingClientRect(), r = DPR(), G = st._geo; const j = Math.round(((e.clientX - b.left) * r - G.pl) / (st.width - G.pl - G.pr) * G.N); scrub = Math.max(0, Math.min(path.length - 1, j)); shown = path.length - 1; redraw(); });
  st.addEventListener("pointerleave", () => { scrub = -1; redraw(); });
  onVisible(fig, v => visible = v);
  loop(dt => { if (visible && scrub < 0 && shown < path.length - 1) { shown = Math.min(path.length - 1, shown + Math.max(1, Math.round(dt * 14))); redraw(); } });
  window.addEventListener("resize", redraw); switchMaze("large");
}

window.__mapfig = { sixRooms, gzJSON, viridis, REGION, sizeCanvas, seg, onVisible, loop, dot, fmtT, drawSix, DPR, INK, PAPER, CALM, b64bytes };
function boot() {
  if (!("DecompressionStream" in window)) { document.querySelectorAll(".ifig .readout").forEach(e => e.textContent = "This browser is too old for the interactive figures."); }
  for (const id of ["ar-plot", "md-maze", "md-map", "m3-maze", "p6-strip", "pl-strip"]) { const c = document.getElementById(id); if (!c) continue;
    c.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") c.dispatchEvent(new PointerEvent("pointermove", { clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType })); }); }
  for (const f of [initRat, initSpread, initArea, initMDS, initPlanExact, initPlanner, initMap3D]) { try { const p = f(); if (p && p.catch) p.catch(e => console.error(e)); } catch (e) { console.error(e); } }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
