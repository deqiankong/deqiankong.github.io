/* Part I, Figure 4 (ours): one maze at six horizons, seen as one cell (a place field), as all cells (a tiling
   of the maze), and as the population (a map in the embedding space).
   Uses the helpers and the maze that figures.js shares in window.__mapfig, and the fields in #gz-scales
   (series/build_scales.py). Each horizon has its own fitted cells, so what is carried from one horizon to
   the next is the marked place, never a cell. */
(() => {
"use strict";
const K = window.__mapfig, fig = document.getElementById("fig-scales");
if (!K || !fig) return;
const el = id => document.getElementById(id);
(async () => {
  const { sixRooms, gzJSON, viridis, REGION, sizeCanvas, seg, onVisible, loop, dot, fmtT, drawSix, DPR, INK, PAPER, CALM, b64bytes } = K;
  const M = await sixRooms(), D = await gzJSON("gz-scales");
  const cc = el("sc-cell"), ct = el("sc-tiles"), cp = el("sc-map"), sl = el("sc-t"), tv = el("sc-tv"), btn = el("sc-play"), rd = el("sc-read");
  const L = D.levels.map(l => ({ t: l.t, frame: l.frame, n: l.n, peak: l.peak, win: new Uint16Array(b64bytes(l.win).buffer), fields: b64bytes(l.fields) }));
  const F = M.mds_t.length, sc = M.mds_scale / 32767, ASPECT = M.ny / M.nx;

  // the colour of a place: how far along the maze it is, or its room (as the map figure had it)
  const D0 = M.bfs(M.cellAt(6, 15)), dmax = Math.max(...D0); let colour = "along";
  const roomOf = k => { const [i, j] = M.rc[k]; return (i > 12 ? 3 : 0) + (j > 28 ? 2 : j > 14 ? 1 : 0); };
  const col = k => colour === "along" ? viridis(D0[k] / dmax) : REGION[[1, 0, 5, 2, 3, 4][roomOf(k)]];

  let lev = 0, pos = L[0].frame, sel = M.cellAt(6, 7), playing = false, hold = 0, vis = false, V = null, P = [];
  const field = c => L[lev].fields.subarray(c * M.n, (c + 1) * M.n);                 // 0..255, relative to the cell's own peak
  const cellOf = () => L[lev].win[sel];                                        // the cell that fires most at the marked place

  function ring(g, x, y, r) { dot(g, x, y, 3.4 * r, PAPER(), INK(), 1.5 * r); }
  function edges(g, V, inside) {                                               // outline of a set of places
    g.beginPath();
    for (let k = 0; k < M.n; k++) { if (!inside(k)) continue; const [i, j] = M.rc[k], x = V.X(j), y = V.Y(i), s = V.s;
      const out = (a, b) => { const q = M.cellAt(a, b); return q < 0 || !inside(q); };
      if (out(i - 1, j)) { g.moveTo(x, y); g.lineTo(x + s, y); } if (out(i + 1, j)) { g.moveTo(x, y + s); g.lineTo(x + s, y + s); }
      if (out(i, j - 1)) { g.moveTo(x, y); g.lineTo(x, y + s); } if (out(i, j + 1)) { g.moveTo(x + s, y); g.lineTo(x + s, y + s); } }
    g.stroke();
  }
  function drawMazes() {
    const A = L[lev], c = cellOf(), f = field(c), r = DPR(), [si, sj] = M.rc[sel];
    // one cell: its firing rate at every place, in the colours of the other field pictures
    sizeCanvas(cc, ASPECT); V = drawSix(cc, M, k => viridis(f[k] / 255));
    ring(cc.getContext("2d"), V.cx(sj), V.cy(si), r);
    // all cells: each place goes to the cell that fires most there
    sizeCanvas(ct, ASPECT); const Vt = drawSix(ct, M, k => col(A.peak[A.win[k]])), g = ct.getContext("2d");
    g.lineWidth = Math.max(1, .8 * r); g.strokeStyle = PAPER(); g.beginPath();
    for (let k = 0; k < M.n; k++) { const [i, j] = M.rc[k], a = M.cellAt(i, j + 1), b = M.cellAt(i + 1, j), x = Vt.X(j), y = Vt.Y(i), s = Vt.s;
      if (a >= 0 && A.win[a] !== A.win[k]) { g.moveTo(x + s, y); g.lineTo(x + s, y + s); }
      if (b >= 0 && A.win[b] !== A.win[k]) { g.moveTo(x, y + s); g.lineTo(x + s, y + s); } }
    g.stroke();
    g.lineWidth = 1.8 * r; g.strokeStyle = INK(); g.lineJoin = "round"; g.lineCap = "round"; edges(g, Vt, k => A.win[k] === c);
    ring(g, Vt.cx(sj), Vt.cy(si), r);
    let half = 0; for (let k = 0; k < M.n; k++) if (f[k] > 127.5) half++;
    rd.innerHTML = `the marked cell fires above half of its peak at <b>${half}</b> of ${M.n} places · <b>${A.n}</b> place fields tile the maze`;
    tv.textContent = "t = " + fmtT(A.t);
  }
  function drawMap() {
    sizeCanvas(cp, ASPECT); const g = cp.getContext("2d"), w = cp.width, h = cp.height, r = DPR(); g.clearRect(0, 0, w, h);
    const i = Math.min(F - 2, Math.floor(pos)), f = pos - i, Z = new Array(M.n); let mx = 1e-9, my = 1e-9;
    for (let k = 0; k < M.n; k++) { const a = (i * M.n + k) * 2, b = ((i + 1) * M.n + k) * 2;
      const x = (M.mds[a] + (M.mds[b] - M.mds[a]) * f) * sc, y = (M.mds[a + 1] + (M.mds[b + 1] - M.mds[a + 1]) * f) * sc;
      Z[k] = [x, y]; mx = Math.max(mx, Math.abs(x)); my = Math.max(my, Math.abs(y)); }
    const k = Math.min(w * .46 / mx, h * .44 / my);                             // each horizon fills the panel
    P = Z.map(([x, y]) => [w / 2 + x * k, h / 2 - y * k]);
    for (let q = 0; q < M.n; q++) dot(g, P[q][0], P[q][1], 1.9 * r, col(q));
    ring(g, P[sel][0], P[sel][1], r);
  }
  const draw = () => { drawMazes(); drawMap(); };
  function setLev(v, jump) { lev = Math.max(0, Math.min(L.length - 1, v)); sl.value = lev; if (jump || CALM) pos = L[lev].frame; drawMazes(); drawMap(); }
  function mark(k) { if (k >= 0 && k !== sel) { sel = k; draw(); } }

  sl.max = L.length - 1;
  sl.addEventListener("input", () => { playing = false; btn.textContent = "play"; setLev(Math.round(+sl.value)); });
  btn.addEventListener("click", () => { playing = !playing; btn.textContent = playing ? "pause" : "play"; hold = .5;
    if (playing && lev >= L.length - 1) setLev(0, true); });
  seg(fig, "colour", v => { colour = v; draw(); });
  const onMaze = c => e => { if (!V) return; const b = c.getBoundingClientRect(), r = DPR(), [i, j] = V.at((e.clientX - b.left) * r, (e.clientY - b.top) * r); mark(M.cellAt(i, j)); };
  const onMap = e => { const b = cp.getBoundingClientRect(), r = DPR(), x = (e.clientX - b.left) * r, y = (e.clientY - b.top) * r; let best = -1, bd = (10 * r) ** 2;
    P.forEach((p, q) => { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; best = q; } }); mark(best); };
  for (const [c, f] of [[cc, onMaze(cc)], [ct, onMaze(ct)], [cp, onMap]]) { c.addEventListener("pointermove", f); c.addEventListener("pointerdown", f); }

  let started = false; onVisible(fig, v => { vis = v; if (v && !started && !CALM) { started = true; playing = true; btn.textContent = "pause"; hold = 1.2; } });
  loop(dt => {
    if (!vis) return;
    const target = L[lev].frame;
    if (pos !== target) { const step = dt * 9; pos = Math.abs(target - pos) <= step ? target : pos + Math.sign(target - pos) * step; drawMap(); return; }
    if (!playing) return;
    hold -= dt; if (hold > 0) return;
    if (lev >= L.length - 1) { playing = false; btn.textContent = "play"; return; }
    hold = 1.1; setLev(lev + 1);
  });
  window.addEventListener("resize", draw); draw();
})().catch(e => console.error(e));
})();
