(() => {
  const params = new URLSearchParams(location.search);
  const PRESENTER = params.has('presenter');
  const PRINT = params.has('print');
  const stage = document.getElementById('stage');
  const slides = [...stage.querySelectorAll(':scope > section.slide')];
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('bs2026-deck') : null;
  const MARK = document.getElementById('mark-src')?.getAttribute('src') || '';

  // section bookkeeping and chrome
  let sec = '', depth = 0;
  const TICKS = ['LLM APIs', 'Models', 'MCP'];
  const MAIN = slides.findIndex(s => s.getAttribute('aria-label') === 'Thanks') + 1 || slides.length;
  slides.forEach((s, n) => {
    if (s.dataset.sec) sec = s.dataset.sec;
    s.dataset.secName = sec;
    if (s.dataset.depth !== undefined) depth = +s.dataset.depth;
    if (depth > 0 && !s.classList.contains('title')) {
      s.classList.add('deep');
      const g = document.createElement('div');
      g.className = 'gauge';
      g.innerHTML = '<span class="glabel">depth</span>' + TICKS.map((t, j) =>
        '<i style="top:' + ((j + 1) * 20) + '%" class="' + (j + 1 === Math.floor(depth) ? 'cur' : '') + '"><b>0' + (j + 1) + '</b><em>' + t + '</em></i>').join('') +
        '<u style="top:' + (depth * 20) + '%"></u>';
      s.appendChild(g);
    }
    if (!s.hasAttribute('data-nochrome')) {
      const c = document.createElement('footer');
      c.className = 'chrome';
      c.innerHTML = '<img class="mark" alt="Redpanda" src="' + MARK + '">' +
        '<span>Johannes Brüderl</span><span class="sep">/</span><span>Build Stuff 2026</span>' +
        (sec ? '<span class="sep">/</span><span class="sec">' + sec + '</span>' : '') +
        '<span class="num">' + (n < MAIN ? String(n + 1).padStart(2, '0') + ' / ' + String(MAIN).padStart(2, '0') : 'B' + String(n + 1 - MAIN).padStart(2, '0')) + '</span>';
      s.appendChild(c);
    }
  });

  const steps = (s) => [...s.querySelectorAll('[data-step]')].sort((a, b) => (+a.dataset.step || 0) - (+b.dataset.step || 0));
  let i = 0, k = 0; // slide, revealed steps

  function groups(s) {
    // elements sharing a data-step number reveal together
    const out = []; const seen = new Map();
    for (const el of steps(s)) {
      const key = el.dataset.step || ('_' + out.length);
      if (!seen.has(key)) { seen.set(key, out.length); out.push([]); }
      out[seen.get(key)].push(el);
    }
    return out;
  }

  function render(fromRemote) {
    slides.forEach((s, n) => s.classList.toggle('active', n === i));
    const g = groups(slides[i]);
    g.forEach((els, n) => els.forEach((el) => el.classList.toggle('on', n < k)));
    slides[i].querySelectorAll('[data-until]').forEach((el) => {
      const n = g.findIndex((els) => els[0].dataset.step === el.dataset.until);
      el.classList.toggle('gone', n >= 0 && n < k);
    });
    const want = '#' + (i + 1) + (k ? '.' + k : '');
    if (location.hash !== want) history.replaceState(null, '', want);
    progress();
    if (!fromRemote && chan) chan.postMessage({ i, k });
    if (PRESENTER) presenter();
  }

  function go(n, kk = 0) { i = Math.max(0, Math.min(slides.length - 1, n)); k = kk; render(); }
  function next() {
    const g = groups(slides[i]);
    if (k < g.length) { k++; render(); return; }
    if (i < slides.length - 1) go(i + 1);
  }
  function prev() {
    if (k > 0) { k--; render(); return; }
    if (i > 0) go(i - 1, groups(slides[i - 1]).length);
  }

  // scale the fixed 1920x1080 stage to the window
  function fit() {
    if (document.body.classList.contains('overview') || PRINT) return;
    if (PRESENTER) return;
    stage.style.transform = 'scale(' + Math.min(innerWidth / 1920, innerHeight / 1080) + ')';
  }

  // progress bar, one segment per section
  const bar = document.createElement('div'); bar.id = 'progress';
  const secs = [...new Set(slides.slice(0, MAIN).map((s) => s.dataset.secName))];
  secs.forEach(() => { const e = document.createElement('i'); e.appendChild(document.createElement('b')); bar.appendChild(e); });
  document.body.appendChild(bar);
  function progress() {
    const cur = slides[i].dataset.secName;
    secs.forEach((name, n) => {
      const mine = slides.slice(0, MAIN).map((s, idx) => [s, idx]).filter(([s]) => s.dataset.secName === name);
      const first = mine[0][1], last = mine[mine.length - 1][1];
      let f = i > last ? 1 : i < first ? 0 : (i - first + 1) / (last - first + 1);
      bar.children[n].firstChild.style.transform = 'scaleX(' + f + ')';
    });
  }

  const black = document.createElement('div'); black.id = 'black'; document.body.appendChild(black);

  function overview(on) {
    document.body.classList.toggle('overview', on);
    if (on) { stage.style.transform = ''; slides[i].scrollIntoView({ block: 'center' }); }
    else fit();
  }
  slides.forEach((s, n) => s.addEventListener('click', () => { if (document.body.classList.contains('overview')) { overview(false); go(n, groups(s).length); } }));

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const ov = document.body.classList.contains('overview');
    switch (e.key) {
      case 'ArrowRight': case 'PageDown': case ' ': case 'ArrowDown': if (!ov) { next(); e.preventDefault(); } break;
      case 'ArrowLeft': case 'PageUp': case 'ArrowUp': if (!ov) { prev(); e.preventDefault(); } break;
      case 'Home': go(0); break;
      case 'End': go(slides.length - 1); break;
      case 'f': case 'F': document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); break;
      case 'o': case 'O': overview(!ov); break;
      case 'Escape': if (ov) overview(false); break;
      case 'b': case 'B': case '.': document.body.classList.toggle('blacked'); break;
      case 'p': case 'P': window.open(location.pathname + '?presenter' + location.hash, 'bs-presenter', 'width=1500,height=900'); break;
      case 't': case 'T': timerReset(); break;
    }
  });

  // clicker / touch
  let tx = null;
  addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; }, { passive: true });
  addEventListener('touchend', (e) => { if (tx === null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 50) (dx < 0 ? next : prev)(); tx = null; });

  chan && (chan.onmessage = (m) => { i = m.data.i; k = m.data.k; render(true); });

  // ---------- presenter view ----------
  let t0 = +localStorage.getItem('bs2026-t0') || 0;
  function timerReset() { t0 = Date.now(); localStorage.setItem('bs2026-t0', t0); }
  const fmt = (ms) => { const neg = ms < 0; ms = Math.abs(ms); const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return (neg ? '-' : '') + m + ':' + String(s).padStart(2, '0'); };
  function plannedAt(n) { for (let j = n; j >= 0; j--) if (slides[j].dataset.at) return +slides[j].dataset.at; return 0; }

  let P;
  function presenterSetup() {
    document.body.classList.add('presenter');
    const css = document.createElement('style');
    css.textContent = String.raw`
      body.presenter { background: #06070f; overflow: hidden; font-family: var(--body); }
      body.presenter #stage, body.presenter #progress { display: none; }
      .pv { position: fixed; inset: 0; display: flex; gap: 16px; padding: 14px; }
      .pv .frame { position: relative; background: #000; border: 1px solid var(--line); overflow: hidden; }
      .pv .frame .slide { opacity: 1; visibility: visible; transform-origin: 0 0; }
      .pv .lab { font-family: var(--mono); font-size: 13px; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin: 0 0 4px; }
      .pv .pl { flex: none; display: flex; flex-direction: column; gap: 10px; }
      .pv .side { flex: 1; display: flex; flex-direction: column; gap: 10px; min-width: 0; min-height: 0; }
      .pv .pnotes { flex: 1; overflow: auto; font-size: 25px; line-height: 1.4; color: var(--ink); background: var(--bg-3); border: 1px solid var(--line); padding: 16px 22px; scrollbar-color: var(--line-strong) transparent; }
      .pv .pnotes ul { margin: 0; padding-left: 24px; } .pv .pnotes li { margin-bottom: 10px; padding-left: 4px; }
      .pv .pnotes.steps li.past { opacity: .45; } .pv .pnotes.steps li.now { color: #fff; box-shadow: -14px 0 0 -10px var(--cyan); }
      .pv .clock { display: flex; gap: 28px; align-items: baseline; font-family: var(--mono); color: var(--ink); }
      .pv .clock b { font-size: 44px; font-weight: 500; } .pv .clock .d { font-size: 24px; }
      .pv .clock .late { color: var(--bad); } .pv .clock .early { color: var(--green); }
      .pv .meta { font-family: var(--mono); font-size: 15px; color: var(--muted); }
    `;
    document.head.appendChild(css);
    P = document.createElement('div'); P.className = 'pv';
    P.innerHTML = '<div class="pl"><div><p class="lab">Now</p><div class="frame cur"></div></div>' +
      '<div><p class="lab">Next</p><div class="frame nxt"></div></div></div>' +
      '<div class="side"><div class="clock"><b class="el">0:00</b><span class="d"></span><span class="meta wall"></span></div>' +
      '<p class="meta pos"></p><div class="pnotes"></div>' +
      '<p class="meta">←/→ navigate · T reset timer · B black · O overview</p></div>';
    document.body.appendChild(P);
    setInterval(tick, 500);
    addEventListener('resize', presenter);
  }
  function place(frame, slide, kk) {
    frame.innerHTML = '';
    if (!slide) return;
    const c = slide.cloneNode(true); c.classList.add('active');
    const g = groups(c); g.forEach((els, n) => els.forEach((el) => el.classList.toggle('on', n < kk)));
    const w = frame.clientWidth; frame.style.height = Math.round(w * 9 / 16) + 'px';
    c.style.transform = 'scale(' + (w / 1920) + ')';
    frame.appendChild(c);
  }
  function presenter() {
    if (!P) return;
    const NX = 0.45;
    const fh = (innerHeight - 28 - 10 - 2 * 21) / (1 + NX);
    const fw = Math.floor(Math.min(fh * 16 / 9, innerWidth * 0.64));
    P.querySelector('.cur').style.width = fw + 'px';
    P.querySelector('.nxt').style.width = Math.floor(fw * NX) + 'px';
    place(P.querySelector('.cur'), slides[i], k);
    const g = groups(slides[i]);
    if (k < g.length) place(P.querySelector('.nxt'), slides[i], k + 1);
    else place(P.querySelector('.nxt'), slides[i + 1], 0);
    const n = slides[i].querySelector('aside.notes');
    const pn = P.querySelector('.pnotes');
    pn.innerHTML = n ? n.innerHTML : '<span class="dim">no notes</span>';
    const lis = [...pn.querySelectorAll('li')];
    const stepped = lis.some((li) => /^click\b/i.test(li.textContent.trim()));
    pn.classList.toggle('steps', stepped);
    if (stepped) {
      let c = 0, first = null;
      lis.forEach((li) => {
        const cm = li.textContent.trim().match(/^click\b(?:\s+(\d+))?/i);
        if (cm) c = cm[1] ? +cm[1] : c + 1;
        li.classList.toggle('past', c < k); li.classList.toggle('now', c === k);
        if (c === k && !first) first = li;
      });
      if (first) first.scrollIntoView({ block: 'nearest' });
    }
    P.querySelector('.pos').textContent = 'slide ' + (i + 1) + ' / ' + slides.length + ' · step ' + k + ' / ' + g.length + ' · ' + slides[i].dataset.secName + ' · planned ' + plannedAt(i) + ':00';
    tick();
  }
  function tick() {
    if (!P) return;
    const el = t0 ? Date.now() - t0 : 0;
    P.querySelector('.el').textContent = fmt(el);
    const delta = el - plannedAt(i) * 60000;
    const d = P.querySelector('.d');
    d.textContent = t0 ? (delta >= 0 ? '+' : '') + fmt(delta) + ' vs plan' : 'press T to start';
    d.className = 'd ' + (delta > 60000 ? 'late' : delta < -60000 ? 'early' : '');
    P.querySelector('.wall').textContent = new Date().toTimeString().slice(0, 5);
  }

  // ---------- title graph: agentic loop ----------
  function titleLoop() {
    const g = document.querySelector('.slide.title .graph');
    if (!g) return;
    const host = g.closest('.slide'), box = g.querySelector('.sigs');
    const NS = 'http://www.w3.org/2000/svg';
    const mk = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const a in attrs) e.setAttribute(a, attrs[a]); box.appendChild(e); return e; };
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const live = async () => { while (!host.classList.contains('active') || document.hidden) await sleep(400); };
    const CL = [
      { d: 'M300 640 C 440 640, 440 790, 580 790', at: [300, 640], cls: '' },
      { d: 'M250 800 C 415 800, 415 790, 580 790', at: [250, 800], cls: 's2' },
      { d: 'M320 960 C 450 960, 450 790, 580 790', at: [320, 960], cls: 's3' },
    ];
    const TG = { llm: { d: ' C 715 790, 715 620, 850 620', at: [850, 620], wait: 1100 },
      mcp: { d: ' C 740 790, 740 790, 900 790', at: [900, 790], wait: 350 },
      a2a: { d: ' C 715 790, 715 960, 850 960', at: [850, 960], wait: 1400 } };
    const RUNS = [
      [['llm', 'tool_use: jira.search'], ['mcp', 'tool_result'], ['llm', 'tool_use: jira.comment'], ['mcp', 'tool_result'], ['llm', 'tool_use: ask agent'], ['a2a', 'task completed'], ['llm', 'end_turn']],
      [['llm', 'tool_use: grafana.query'], ['mcp', 'tool_result'], ['llm', 'tool_use: grafana.logs'], ['mcp', 'tool_result'], ['llm', 'end_turn']],
      [['llm', 'tool_use: salesforce.find'], ['mcp', 'tool_result'], ['llm', 'end_turn']],
    ];
    const LEG = 1300, DASH = 46;
    CL.forEach((c, ci) => {
      const paths = {}, rings = {};
      for (const t in TG) {
        const p = mk('path', { class: 'sig ' + c.cls, d: c.d + TG[t].d });
        const L = p.getTotalLength();
        p.style.strokeDasharray = DASH + ' ' + (L + 200); p.style.strokeDashoffset = DASH;
        paths[t] = [p, L];
        rings[t] = mk('circle', { class: 'ring ' + c.cls, cx: TG[t].at[0], cy: TG[t].at[1], r: 8 });
      }
      const say = mk('text', { class: 'say ' + c.cls, x: c.at[0] - 8, y: c.at[1] + 36 });
      const hop = (t, back) => {
        const [p, L] = paths[t];
        const f = [{ strokeDashoffset: DASH }, { strokeDashoffset: -L }];
        return p.animate(back ? f.reverse() : f, { duration: LEG, easing: 'ease-in-out' }).finished;
      };
      const ping = (t) => rings[t].animate([{ r: 8, opacity: .9 }, { r: 26, opacity: 0 }], { duration: 700, easing: 'ease-out' });
      (async () => {
        await sleep(ci * 2200);
        for (;;) {
          for (const [t, label] of RUNS[ci]) {
            await live();
            await hop(t, false);
            ping(t);
            await sleep(TG[t].wait);
            await hop(t, true);
            say.textContent = label;
            say.animate([{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .8 }, { opacity: 0 }], { duration: 1700 });
            await sleep(450);
          }
          await sleep(2600);
        }
      })();
    });
  }

  // ---------- boot ----------
  if (PRINT) { document.body.classList.add('print'); slides.forEach((s) => { s.classList.add('active'); steps(s).forEach((e) => e.classList.add('on')); }); return; }
  const m = location.hash.match(/^#(\d+)(?:\.(\d+))?/);
  if (m) { i = Math.max(0, Math.min(slides.length - 1, +m[1] - 1)); k = +(m[2] || 0); }
  addEventListener('hashchange', () => {
    const h = location.hash.match(/^#(\d+)(?:\.(\d+))?/);
    if (h) { i = Math.max(0, Math.min(slides.length - 1, +h[1] - 1)); k = +(h[2] || 0); render(true); }
  });
  if (PRESENTER) presenterSetup();
  addEventListener('resize', fit);
  fit();
  render(true);
  if (!PRESENTER) titleLoop();
})();
