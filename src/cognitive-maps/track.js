/* Part I, Figure 1: a simulated place-cell recording on a loop track.
   Ours (not part of the coauthor's figures.js). It is an illustration of what a recording looks like, not data and
   not the model of the note: each cell is given one preferred place, and its spikes are random with a rate that peaks there. */
(() => {
"use strict";
function init() {
  const fig = document.getElementById("fig-track"); if (!fig) return;
  const CALM = !!window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;   // then nothing moves by itself
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const INK = () => css("--ink") || "#161513", MUTED = () => css("--muted") || "#5d5b56", PAPER = () => css("--paper") || "#fffdf6", SERIF = () => css("--serif") || "serif";
  const DPR = () => window.devicePixelRatio || 1;
  const COL = ["#0072B2", "#E69F00", "#009E73", "#CC79A7", "#D55E00", "#56B4E9", "#332288", "#882255"];
  const cv = document.getElementById("tk-track"), fv = document.getElementById("tk-fields"), rd = document.getElementById("tk-read");
  const btn = document.getElementById("tk-play"), rst = document.getElementById("tk-new");
  const N = 8, LAPS = 8, HZ = 60, BINS = 72, PEAK = 16, BASE = 0.12, SHOWN = 20;   // rates in spikes per second
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // the whole session is simulated up front, so it can be replayed and shown complete
  let seed = 5, S, t = 0, running = false, started = false;
  function simulate() {
    const rnd = mulberry(seed++), c = [], w = [];
    for (let i = 0; i < N; i++) { c.push(((i + .15 + .7 * rnd()) / N) % 1); w.push(.032 + .03 * rnd()); }   // preferred place and field width, in laps
    const pos = [], lat = [], spikes = [];            // per frame: laps run so far, sideways offset in [-1, 1]; spikes: frame, cell, frame, cell, ...
    let u = 0, v = 1 / 6.5, l = 0, k = 0;
    while (u < LAPS && k < HZ * 150) {
      v = clamp(v + (rnd() - .5) * .012 + (1 / 6.5 - v) * .01, .07, .24);   // the rat speeds up and slows down
      l = clamp(l + (rnd() - .5) * .09 - l * .025, -1, 1);
      u += v / HZ; pos.push(u); lat.push(l);
      const th = u % 1;
      for (let i = 0; i < N; i++) { let d = Math.abs(th - c[i]); d = Math.min(d, 1 - d);
        if (rnd() < (BASE + PEAK * Math.exp(-d * d / (2 * w[i] * w[i]))) / HZ) spikes.push(k, i); }
      k++;
    }
    S = { pos, lat, spikes, frames: k };
  }

  // an oval track, walked at constant arc length
  let G = null;
  function geometry() {
    const W = cv.width, H = cv.height, a = W * .43, b = H * .34, tw = Math.min(W * .075, H * .2), M = 720, xs = [], ys = [], L = [0];
    for (let i = 0; i <= M; i++) { const f = -Math.PI / 2 + 2 * Math.PI * i / M; xs.push(W / 2 + a * Math.cos(f)); ys.push(H / 2 + b * Math.sin(f));
      if (i) L.push(L[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1])); }
    G = { W, H, a, b, tw, M, xs, ys, L };
  }
  function at(u, lat) {                               // point and heading at u laps
    const { M, xs, ys, L, tw } = G, s = (u % 1) * L[M]; let lo = 0, hi = M;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= s) lo = m; else hi = m; }
    const f = (s - L[lo]) / (L[hi] - L[lo] || 1), x = xs[lo] + (xs[hi] - xs[lo]) * f, y = ys[lo] + (ys[hi] - ys[lo]) * f;
    const dx = xs[hi] - xs[lo], dy = ys[hi] - ys[lo], n = Math.hypot(dx, dy) || 1;
    return [x - dy / n * lat * tw * .3, y + dx / n * lat * tw * .3, Math.atan2(dy, dx)];
  }
  function rat(g, x, y, ang, s) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.strokeStyle = "#8b7d74"; g.lineWidth = s * .09; g.lineCap = "round"; g.beginPath(); g.moveTo(-s * .55, 0); g.bezierCurveTo(-s * .95, s * .1, -s * 1.05, -s * .35, -s * 1.35, -s * .2); g.stroke();
    g.fillStyle = "#9c9189"; g.beginPath(); g.ellipse(-s * .1, 0, s * .52, s * .32, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(s * .25, -s * .22); g.quadraticCurveTo(s * .75, -s * .05, s * .78, 0); g.quadraticCurveTo(s * .75, s * .05, s * .25, s * .22); g.fill();
    g.fillStyle = "#e7a7a2"; g.beginPath(); g.arc(s * .3, -s * .24, s * .13, 0, 7); g.arc(s * .3, s * .24, s * .13, 0, 7); g.fill();
    g.fillStyle = "#161513"; g.beginPath(); g.arc(s * .52, -s * .09, s * .04, 0, 7); g.arc(s * .52, s * .09, s * .04, 0, 7); g.fill();
    g.restore();
  }

  function draw() {
    const w0 = Math.min(cv.parentElement.clientWidth, 560), r = DPR(), asp = w0 < 480 ? .56 : .4;
    cv.style.width = w0 + "px"; cv.style.height = (w0 * asp) + "px"; cv.width = Math.round(w0 * r); cv.height = Math.round(w0 * asp * r);
    geometry();
    const g = cv.getContext("2d"), { W, H, a, b, tw } = G, k = Math.min(S.frames - 1, Math.floor(t));
    g.clearRect(0, 0, W, H);
    g.fillStyle = "#ece8de"; g.beginPath(); g.ellipse(W / 2, H / 2, a + tw / 2, b + tw / 2, 0, 0, 7); g.fill();
    g.fillStyle = PAPER(); g.beginPath(); g.ellipse(W / 2, H / 2, a - tw / 2, b - tw / 2, 0, 0, 7); g.fill();
    g.strokeStyle = INK(); g.lineWidth = 1.4 * r;
    g.beginPath(); g.ellipse(W / 2, H / 2, a + tw / 2, b + tw / 2, 0, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(W / 2, H / 2, a - tw / 2, b - tw / 2, 0, 0, 7); g.stroke();
    g.strokeStyle = MUTED(); g.lineWidth = r; g.beginPath(); g.moveTo(W / 2, H / 2 - b - tw / 2); g.lineTo(W / 2, H / 2 - b + tw / 2); g.stroke();
    g.font = `italic ${Math.round(13 * r)}px ${SERIF()}`; g.fillStyle = MUTED(); g.textAlign = "center"; g.textBaseline = "top"; g.fillText("start", W / 2, H / 2 - b + tw / 2 + 5 * r);
    let shown = 0;
    for (let q = 0; q < S.spikes.length; q += 2) { const f = S.spikes[q]; if (f > k) break; shown++;
      const [x, y] = at(S.pos[f], S.lat[f]), fresh = k - f < HZ * .22;
      g.globalAlpha = fresh ? 1 : .72; g.fillStyle = COL[S.spikes[q + 1]]; g.beginPath(); g.arc(x, y, (fresh ? 4.6 : 2.7) * r, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    const [x, y, ang] = at(S.pos[k], S.lat[k]); rat(g, x, y, ang, tw * .62);
    const lap = Math.min(LAPS, Math.floor(S.pos[k]) + 1);
    rd.innerHTML = `lap <b>${lap}</b> of ${LAPS} · <b>${shown}</b> spikes from ${N} cells`;
    drawFields(k);
  }
  function drawFields(k) {
    const w0 = Math.min(fv.parentElement.clientWidth, 560), r = DPR(), row = 20, hCss = row * N + 52;
    fv.style.width = w0 + "px"; fv.style.height = hCss + "px"; fv.width = Math.round(w0 * r); fv.height = Math.round(hCss * r);
    const g = fv.getContext("2d"), w = fv.width, h = fv.height, pl = 62 * r, pr = 14 * r, pt = 10 * r, pb = 40 * r, rh = (h - pt - pb) / N;
    const occ = new Float32Array(BINS), cnt = new Float32Array(BINS * N);
    for (let f = 0; f <= k; f++) occ[Math.min(BINS - 1, Math.floor((S.pos[f] % 1) * BINS))] += 1 / HZ;
    for (let q = 0; q < S.spikes.length; q += 2) { const f = S.spikes[q]; if (f > k) break; cnt[S.spikes[q + 1] * BINS + Math.min(BINS - 1, Math.floor((S.pos[f] % 1) * BINS))] += 1; }
    const sm = (v, o, j) => (v[o + (j + BINS - 1) % BINS] + 2 * v[o + j] + v[o + (j + 1) % BINS]) / 4;
    const X = j => pl + (j + .5) / BINS * (w - pl - pr);
    g.clearRect(0, 0, w, h); g.font = `${Math.round(13 * r)}px ${SERIF()}`; g.textBaseline = "middle";
    for (let i = 0; i < N; i++) {
      const y0 = pt + (i + 1) * rh;
      g.strokeStyle = css("--rule") || "#d8d5cb"; g.lineWidth = r; g.beginPath(); g.moveTo(pl, y0); g.lineTo(w - pr, y0); g.stroke();
      g.fillStyle = COL[i]; g.beginPath(); g.arc(pl - 46 * r, y0 - rh * .35, 3.6 * r, 0, 7); g.fill();
      g.fillStyle = MUTED(); g.textAlign = "left"; g.fillText("cell " + (i + 1), pl - 38 * r, y0 - rh * .35);
      // the rate is drawn only where the rat has already been
      g.fillStyle = COL[i]; g.strokeStyle = COL[i]; g.lineWidth = 1.4 * r; let open = false, x0 = 0;
      const close = xe => { g.stroke(); g.lineTo(xe, y0); g.lineTo(x0, y0); g.closePath(); g.globalAlpha = .28; g.fill(); g.globalAlpha = 1; open = false; };
      for (let j = 0; j < BINS; j++) {
        if (occ[j] <= 0) { if (open) close(X(j - 1)); continue; }
        const rate = sm(cnt, i * BINS, j) / Math.max(1e-6, sm(occ, 0, j)), yy = y0 - Math.min(1, rate / SHOWN) * rh * .9;
        if (!open) { g.beginPath(); g.moveTo(X(j), yy); x0 = X(j); open = true; } else g.lineTo(X(j), yy);
      }
      if (open) close(X(BINS - 1));
    }
    const xn = pl + (S.pos[k] % 1) * (w - pl - pr);
    g.strokeStyle = INK(); g.lineWidth = r; g.beginPath(); g.moveTo(xn, pt); g.lineTo(xn, h - pb); g.stroke();
    g.fillStyle = MUTED(); g.textBaseline = "top"; g.textAlign = "left"; g.fillText("start", pl, h - pb + 5 * r);
    g.textAlign = "right"; g.fillText("one lap", w - pr, h - pb + 5 * r);
    g.textAlign = "center"; g.fillText("position along the track", (pl + w - pr) / 2, h - pb + 20 * r);
  }

  function reset(play) { simulate(); t = CALM && !play ? S.frames - 1 : 0; running = !!play; btn.textContent = running ? "pause" : "play"; draw(); }
  btn.addEventListener("click", () => { if (!running && t >= S.frames - 1) t = 0; running = !running; started = true; btn.textContent = running ? "pause" : "play"; draw(); });
  rst.addEventListener("click", () => { started = true; reset(running || !CALM); });
  let vis = false;
  const seen = v => { vis = v; if (v && !started && !CALM) { started = true; running = true; btn.textContent = "pause"; } };
  if ("IntersectionObserver" in window) new IntersectionObserver(es => es.forEach(e => seen(e.isIntersecting)), { threshold: 0.02 }).observe(fig); else seen(true);
  let last = performance.now();
  (function tick(now) {
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (running && vis) { t += dt * HZ * 1.5; if (t >= S.frames - 1) { t = S.frames - 1; running = false; btn.textContent = "play"; } draw(); }
    requestAnimationFrame(tick);
  })(last);
  window.addEventListener("resize", draw); reset(false);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
