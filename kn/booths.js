(async function () {
  const FW = 600, FH = 950, PAL = ['#4e79a7', '#f28e2b', '#59a14f', '#e15759', '#b07aa1', '#c9a227', '#2a9d9a', '#9c755f'];
  const DIM = '#d3d6dc', HI = '#d6336c';
  const $ = id => document.getElementById(id);
  const [P, S, O, KN] = await Promise.all(['booth-tool/points', 'booth-tool/seats', 'booth-tool/outlines', 'kn/booths-names'].map(f => fetch(f + '.json').then(r => r.json())));
  O.forEach(o => { o.en = o.name; o.name = KN.ac[o.name]; o.district = KN.district[o.district]; });
  S.forEach((m, p) => { m.map = ['ತಟಸ್ಥ', 'NDA ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು', 'INC ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು'][p]; m.seats.forEach(s => { s.label = KN.label[s.label]; s.district = KN.district[s.district]; s.org = s.org.map(([n, pc]) => [KN.org[n], pc]); }); });
  const RES = { General: 'ಸಾಮಾನ್ಯ', SC: 'ಎಸ್‌ಸಿ', ST: 'ಎಸ್‌ಟಿ' };
  const N = P.x.length, X = new Float32Array(N), Y = new Float32Array(N);
  for (let i = 0; i < N; i++) { X[i] = P.x[i] / 10; Y[i] = P.y[i] / 10; }
  const acName = {}; O.forEach(o => acName[o.id] = o);
  const paths = O.map(o => new Path2D(o.d));
  const cell = 6, grid = new Map();
  for (let i = 0; i < N; i++) { const k = Math.floor(X[i] / cell) * 10000 + Math.floor(Y[i] / cell); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  let names = null, namesLoading = null;
  const loadNames = () => namesLoading || (namesLoading = fetch('booth-tool/names.json').then(r => r.json()).then(n => { names = n; return n; })
    .catch(() => { namesLoading = null; return null; }));          // on a failed load, try again next time

  const panels = [...document.querySelectorAll('.panel')], cvs = panels.map(p => p.querySelector('canvas')), ctxs = cvs.map(c => c.getContext('2d'));
  const view = { cx: FW / 2, cy: FH / 2, z: 1 };
  const sel = { mode: 'station', station: -1, map: 0, seat: -1, ac: -1, flip: -1 };
  const FL = ['#5b3e96', '#d6336c', '#12866f'];                          // stayed, left, joined
  let flips = [];
  const flipPart = i => { const f = flips[sel.flip], a = P.seat[0][i] === f.a, b = P.seat[f.p][i] === f.b; return a && b ? 0 : a ? 1 : b ? 2 : -1; };
  let cls = [new Uint8Array(N), new Uint8Array(N), new Uint8Array(N)], hiList = null;
  const size = () => cvs.map(c => { const w = c.clientWidth || 300; return [w, w * FH / FW]; });
  let dims = [[300, 475], [300, 475], [300, 475]];
  const scaleOf = p => dims[p][0] / FW * view.z;

  function layout() {
    const dpr = window.devicePixelRatio || 1;
    cvs.forEach((c, p) => { const w = c.clientWidth; if (!w) return; const h = Math.round(w * FH / FW); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.height = h + 'px'; dims[p] = [w, h]; });
    draw();
  }

  function compute() {
    for (let p = 0; p < 3; p++) {
      const c = cls[p], sp = P.seat[p];
      const stSeat = sel.station >= 0 ? P.seat[p][sel.station] : -1;
      const touched = new Uint8Array(S[p].seats.length);                 // seats that hold stations of the chosen constituency
      if (sel.mode === 'const' && sel.ac >= 0) for (let i = 0; i < N; i++) if (P.ac[i] === sel.ac) touched[sp[i]] = 1;
      for (let i = 0; i < N; i++) {
        let v;
        const own = S[p].seats[sp[i]].col;
        if (sel.mode === 'station' && sel.station >= 0) v = sp[i] === stSeat ? own : 8;
        else if (sel.mode === 'seat' && sel.seat >= 0) v = P.seat[sel.map][i] === sel.seat ? (p === sel.map ? 9 : own) : 8;      // pink on the chosen map; on the others, each station in its own seat's colour
        else if (sel.mode === 'const' && sel.ac >= 0) v = P.ac[i] === sel.ac ? own : (touched[sp[i]] ? 20 + own : 8);   // 20-27: the rest of those seats, lighter
        else if (sel.mode === 'flip') { const k = p === 0 || p === flips[sel.flip].p ? flipPart(i) : -1; v = k < 0 ? 8 : 28 + k; }     // the third map is not part of the pair
        else v = own;
        if (v !== 8 && v < 20 && $('fade').checked && !P.byname[i]) v += 10;      // 0-7 colours, 8 dim, 9 pink, +10 faded, 20-27 seat-mates
        c[i] = v;
      }
    }
  }

  const colourOf = v => v >= 28 ? FL[v - 28] : v === 8 ? DIM : v === 9 || v === 19 ? HI : v >= 20 ? PAL[v - 20] : PAL[v % 10];
  const buckets = Array.from({ length: 31 }, () => new Int32Array(N)), counts = new Int32Array(31);
  function draw() {
    for (let p = 0; p < 3; p++) {
      const [w, h] = dims[p], g = ctxs[p], dpr = cvs[p].width / w, k = scaleOf(p);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      g.save(); g.translate(w / 2 - view.cx * k, h / 2 - view.cy * k); g.scale(k, k);
      g.strokeStyle = '#a3a8b0'; g.lineWidth = 0.6 / k; paths.forEach(q => g.stroke(q));
      if (sel.mode === 'const' && sel.ac >= 0) { g.strokeStyle = '#222'; g.lineWidth = 1.6 / k; g.stroke(paths[O.findIndex(o => o.id === sel.ac)]); }
      g.restore();
      counts.fill(0);
      const c = cls[p], ox = w / 2 - view.cx * k, oy = h / 2 - view.cy * k;
      for (let i = 0; i < N; i++) {
        const sx = X[i] * k + ox, sy = Y[i] * k + oy;
        if (sx < -4 || sy < -4 || sx > w + 4 || sy > h + 4) continue;
        const b = c[i]; buckets[b][counts[b]++] = i;
      }
      const s = Math.max(1.4, Math.min(5, k * 0.32));
      for (const b of [8, 20, 21, 22, 23, 24, 25, 26, 27, 18, 0, 1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15, 16, 17, 19, 9, 28, 29, 30]) {
        if (!counts[b]) continue;
        g.globalAlpha = b >= 28 ? 1 : b >= 20 ? 0.4: b >= 10 && b !== 19 ? 0.3 : (b === 8 ? 0.55 : 1);
        g.fillStyle = colourOf(b);
        const arr = buckets[b];
        for (let j = 0; j < counts[b]; j++) { const i = arr[j]; g.fillRect(X[i] * k + ox - s / 2, Y[i] * k + oy - s / 2, s, s); }
      }
      g.globalAlpha = 1;
      if (sel.station >= 0) {
        const sx = X[sel.station] * k + ox, sy = Y[sel.station] * k + oy;
        g.lineWidth = 2; g.strokeStyle = '#111'; g.beginPath(); g.arc(sx, sy, 7, 0, 7); g.stroke();
        g.lineWidth = 1; g.strokeStyle = '#fff'; g.beginPath(); g.arc(sx, sy, 9, 0, 7); g.stroke();
      }
    }
  }

  const raf = () => { if (!raf.p) raf.p = requestAnimationFrame(() => { raf.p = 0; draw(); }); };
  function fitTo(idx) {
    if (!idx || !idx.length) { view.cx = FW / 2; view.cy = FH / 2; view.z = 1; return; }
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    idx.forEach(i => { a = Math.min(a, X[i]); b = Math.min(b, Y[i]); c = Math.max(c, X[i]); d = Math.max(d, Y[i]); });
    const w = Math.max(c - a, 12), h = Math.max(d - b, 12);
    view.cx = (a + c) / 2; view.cy = (b + d) / 2; view.z = Math.max(1, Math.min(40, 0.8 * Math.min(FW / w, FH / h)));
  }
  const pick = f => { const r = []; for (let i = 0; i < N; i++) if (f(i)) r.push(i); return r; };

  const seatLabel = (p, i) => S[p].seats[P.seat[p][i]].label;
  const tbl = rows => '<table>' + rows.map((r, j) => '<tr>' + r.map(c => (j ? '<td>' : '<th>') + c).join('') + '</tr>').join('') + '</table>';
  const sw = col => `<span class="sw" style="background:${col}"></span>`;
  const nameOf = i => names ? names[i] : '(ಹೆಸರು ಲೋಡ್ ಆಗುತ್ತಿದೆ…)';

  function top(list, p, n) {      // seats of the given stations on map p
    const m = new Map(); list.forEach(i => m.set(P.seat[p][i], (m.get(P.seat[p][i]) || 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([s, c]) => [sw(PAL[S[p].seats[s].col]) + S[p].seats[s].label, c, Math.round(100 * c / list.length) + '%', S[p].seats[s].n]);
  }

  function info() {
    const el = $('info'); let h = '';
    if (sel.mode === 'station' && sel.station >= 0) {
      const i = sel.station;
      h = `<h3 style="margin:0 0 6px">${names ? names[i] : 'ಮತಗಟ್ಟೆ'}</h3><p class="small">ಈಗಿನ ಕ್ಷೇತ್ರ: ${acName[P.ac[i]].name} (${acName[P.ac[i]].district}). ಇಲ್ಲಿನ ಮತಗಳನ್ನು ಇರಿಸಿದ್ದು: ${P.byname[i] ? 'ಕಟ್ಟಡದ ಹೆಸರಿನಿಂದ (ನಂಬಬಹುದಾದದ್ದು)' : 'ಮತಗಟ್ಟೆ ಸಂಖ್ಯೆಯಿಂದ (ಕಡಿಮೆ ಖಚಿತ)'}.</p>` +
        tbl([['ನಕ್ಷೆ', 'ಈ ಮತಗಟ್ಟೆ ಸೇರುವ ಕ್ಷೇತ್ರ', 'ಆ ಕ್ಷೇತ್ರದ ಮತಗಟ್ಟೆಗಳು', 'ಮೀಸಲು'], ...[0, 1, 2].map(p => { const s = S[p].seats[P.seat[p][i]]; return [S[p].map, sw(PAL[s.col]) + s.label, s.n, RES[s.res]]; })]);
    } else if (sel.mode === 'seat' && sel.seat >= 0) {
      const s = S[sel.map].seats[sel.seat], list = hiList;
      h = `<h3 style="margin:0 0 6px">${s.label}</h3><p class="small">ನಕ್ಷೆ: ${S[sel.map].map} · ${s.district} · ${s.n} ಮತಗಟ್ಟೆಗಳು · ${s.res === 'General' ? 'ಸಾಮಾನ್ಯ ಕ್ಷೇತ್ರ' : RES[s.res] + ' ಮೀಸಲು (ಊಹೆಯ ನಿಯಮ)'}</p>` +
        '<p class="small"><b>ಈಗಿನ ಈ ಕ್ಷೇತ್ರಗಳಿಂದ:</b> ' + s.org.map(([n, pc]) => `${n} ${pc}%`).join(', ') + '</p>' +
        '<p class="small"><b>ಒಳಗಿರುವ ಮುಖ್ಯ ಊರುಗಳು (ಮತಗಟ್ಟೆಗಳ ಸಂಖ್ಯೆಯೊಂದಿಗೆ):</b> ' + s.units.map(u => `${(u[1] || 'ಹೆಸರಿಲ್ಲದ ಪ್ರದೇಶ').replace(/^Ward (?=\d+$)/, 'ವಾರ್ಡ್ ')}${u[2] ? ' (' + u[2] + ')' : ''} ${u[3] < u[4] ? u[4] + 'ರಲ್ಲಿ ' : ''}${u[3]}`).join('; ') + (s.more ? `; ಇನ್ನೂ ${s.more}` : '') + '.</p>' +
        '<p class="small"><b>ಅದೇ ಮತಗಟ್ಟೆಗಳು ಉಳಿದ ನಕ್ಷೆಗಳಲ್ಲಿ:</b></p>' +
        [0, 1, 2].filter(p => p !== sel.map).map(p => `<p class="small" style="margin:6px 0 2px"><b>${S[p].map}</b></p>` + tbl([['ಕ್ಷೇತ್ರ', 'ಇವುಗಳಲ್ಲಿ ಎಷ್ಟು ಮತಗಟ್ಟೆಗಳು', 'ಪಾಲು', 'ಕ್ಷೇತ್ರದ ಒಟ್ಟು'], ...top(list, p, 6)])).join('');
    } else if (sel.mode === 'const' && sel.ac >= 0) {
      const list = hiList, a = acName[sel.ac];
      h = `<h3 style="margin:0 0 6px">${a.name} (ಇಂದು)</h3><p class="small">${a.district} · ${list.length} ಮತಗಟ್ಟೆಗಳು. ಅವು ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತವೆ:</p>` +
        [0, 1, 2].map(p => { const all = new Set(list.map(i => P.seat[p][i])); return `<p class="small" style="margin:8px 0 2px"><b>${S[p].map}</b>: ${all.size > 1 ? `${all.size} ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ಹಂಚಿಹೋಗಿವೆ` : 'ಎಲ್ಲವೂ ಒಂದೇ ಕ್ಷೇತ್ರದಲ್ಲಿವೆ'}</p>` + tbl([['ಕ್ಷೇತ್ರ', 'ಈ ಕ್ಷೇತ್ರದಿಂದ ಬಂದ ಮತಗಟ್ಟೆಗಳು', 'ಅವುಗಳ ಪಾಲು', 'ಕ್ಷೇತ್ರದ ಒಟ್ಟು']  , ...top(list, p, 6)]); }).join('') + '<p class="small">ನಕ್ಷೆಗಳಲ್ಲಿನ ತಿಳಿ ಚುಕ್ಕೆಗಳು ಪ್ರತಿ ಕ್ಷೇತ್ರದ ಉಳಿದ ಭಾಗ: ಬೇರೆ ಕ್ಷೇತ್ರಗಳಿಂದ ಬಂದ ಮತಗಟ್ಟೆಗಳು. ಬೇರೆ ಬೇರೆ ನಕ್ಷೆಗಳ ಎರಡು ಕ್ಷೇತ್ರಗಳು ಒಂದೇ ಈಗಿನ ಕ್ಷೇತ್ರದ ಮತಗಟ್ಟೆಗಳನ್ನು ಹೊಂದಿದ್ದರೂ, ಉಳಿದ ಭಾಗದಲ್ಲಿ ಭಿನ್ನವಾಗಿರಬಹುದು.</p>';
    } else if (sel.mode === 'flip') {
      const f = flips[sel.flip], c = flipCounts(f);
      h = `<h3 style="margin:0 0 6px">${flipTitle(f)}</h3><p class="small">${sw(FL[0])}${c[0]} ಮತಗಟ್ಟೆಗಳು ಉಳಿದವು &nbsp; ${sw(FL[1])}${c[1]} ಹೊರಹೋದವು &nbsp; ${sw(FL[2])}${c[2]} ಹೊಸದಾಗಿ ಸೇರಿದವು</p>` +
        tbl([['ನಕ್ಷೆ', 'ಕ್ಷೇತ್ರ', 'NDA ಮತಗಳು', 'INC ಮತಗಳು', 'ಫಲಿತಾಂಶ'], ...[[0, f.a, f.before], [f.p, f.b, f.after]].map(([p, s, v]) => [S[p].map, S[p].seats[s].label, num(v[0]), num(v[1]), lead(v)])]) +
        `<p class="small">ತಟಸ್ಥ ನಕ್ಷೆ ಮತ್ತು ${f.p === 1 ? 'NDA' : 'INC'} ಕಡೆಗೆ ವಾಲಿಸಿದ ನಕ್ಷೆಯಲ್ಲಿ ಬಣ್ಣ ಹಚ್ಚಲಾಗಿದೆ. ಮೂರನೇ ನಕ್ಷೆಯನ್ನು ಬೂದು ಬಣ್ಣದಲ್ಲಿ ಬಿಡಲಾಗಿದೆ.</p>`;
    } else h = '<p class="small">ಏನನ್ನೂ ಆರಿಸಿಲ್ಲ. ಒಂದು ಮತಗಟ್ಟೆಯನ್ನು ಹುಡುಕಿ, ಹೊಸ ಅಥವಾ ಈಗಿನ ಕ್ಷೇತ್ರವನ್ನು ಆರಿಸಿ, ಅಥವಾ ಒಂದು ಚುಕ್ಕೆಯ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.</p>';
    el.innerHTML = h;
  }

  function refresh(zoom) { compute(); if (zoom) fitTo(sel.mode === 'station' ? (sel.station >= 0 ? [sel.station] : null) : hiList); if (zoom && sel.mode === 'station' && sel.station >= 0) view.z = 9; info(); draw(); }

  const num = v => v.toLocaleString('en-IN');
  const lead = v => `<b>${v[0] > v[1] ? 'NDA' : 'INC'}</b>ಗೆ ${(100 * Math.abs(v[0] - v[1]) / (v[0] + v[1])).toFixed(1)} ಅಂಶಗಳ ಮುನ್ನಡೆ`;
  const short = l => l.replace(/\s*\(.*\)$/, '');
  const flipTitle = f => { const a = short(S[0].seats[f.a].label), b = short(S[f.p].seats[f.b].label); return a === b ? a : `${a} → ${b}`; };
  const flipCounts = f => { const c = [0, 0, 0]; for (let i = 0; i < N; i++) { const a = P.seat[0][i] === f.a, b = P.seat[f.p][i] === f.b; if (a || b) c[a && b ? 0 : a ? 1 : 2]++; } return c; };
  function markFlip() {
    document.querySelectorAll('.flip').forEach((el, j) => el.classList.toggle('on', sel.mode === 'flip' && j === sel.flip));
    $('flipkey').hidden = sel.mode !== 'flip';
    if (sel.mode === 'flip') $('flipkey').innerHTML = `<b>${flipTitle(flips[sel.flip])}:</b> ${sw(FL[0])}ಕ್ಷೇತ್ರದಲ್ಲೇ ಉಳಿದವು &nbsp; ${sw(FL[1])}ಹೊರಹೋದವು &nbsp; ${sw(FL[2])}ಹೊಸದಾಗಿ ಸೇರಿದವು`;
  }
  function showFlip(j) {
    sel.mode = 'flip'; sel.flip = j; sel.station = -1;
    ['station', 'seat', 'const'].forEach(k => { $('m-' + k).setAttribute('aria-pressed', 'false'); $('pane-' + k).hidden = true; });
    hiList = pick(i => flipPart(i) >= 0);
    document.querySelector(`#ptabs button[data-p="${flips[j].p}"]`).click();      // on narrow screens, show the tilted map
    refresh(true); markFlip(); $('ptabs').offsetParent ? $('ptabs').scrollIntoView() : $('flipkey').scrollIntoView();
  }
  function fillFlips() {
    $('flips').innerHTML = flips.map((f, j) => { const c = flipCounts(f);
      return `<article class="flip"><span class="tag">${S[f.p].map}</span><h4>${flipTitle(f)}</h4>` +
        `<p>ತಟಸ್ಥ: ${lead(f.before)}<br>ವಾಲಿಸಿದ್ದು: ${lead(f.after)}</p>` +
        `<p class="small">${c[0]} ಮತಗಟ್ಟೆಗಳು ಉಳಿದವು, ${c[1]} ಹೊರಹೋದವು, ${c[2]} ಹೊಸದಾಗಿ ಸೇರಿದವು</p><button class="bt-btn" data-f="${j}">ನಕ್ಷೆಯಲ್ಲಿ ತೋರಿಸಿ</button></article>`; }).join('');
    document.querySelectorAll('.flip button').forEach(b => b.onclick = () => showFlip(+b.dataset.f));
    $('flipbox').hidden = !flips.length;
  }

  function setMode(m) {
    sel.mode = m; markFlip();['station', 'seat', 'const'].forEach(k => { $('m-' + k).setAttribute('aria-pressed', k === m); $('pane-' + k).hidden = k !== m; });
    sel.station = m === 'station' ? sel.station : -1; hiList = null;
    if (m === 'seat') setSeat(); else if (m === 'const') setConst(); else refresh(true);
  }
  function selectStation(i) {
    sel.mode = 'station'; sel.station = i; hiList = null; markFlip();['station', 'seat', 'const'].forEach(k => { $('m-' + k).setAttribute('aria-pressed', k === 'station'); $('pane-' + k).hidden = k !== 'station'; });
    loadNames().then(() => info()); refresh(true);
  }
  function fillSeats() {
    const p = +$('smap').value, by = {}; S[p].seats.forEach((s, i) => (by[s.district] = by[s.district] || []).push([i, s.label]));
    $('sseat').innerHTML = Object.keys(by).sort().map(d => `<optgroup label="${d}">` + by[d].map(([i, l]) => `<option value="${i}">${l}</option>`).join('') + '</optgroup>').join('');
  }
  function setSeat() { sel.map = +$('smap').value; sel.seat = +$('sseat').value; hiList = pick(i => P.seat[sel.map][i] === sel.seat); refresh(true); }
  function setConst() { sel.ac = +$('cons').value; hiList = pick(i => P.ac[i] === sel.ac); refresh(true); }

  $('cons').innerHTML = O.slice().sort((a, b) => a.name.localeCompare(b.name)).map(o => `<option value="${o.id}">${o.name} (${o.district})</option>`).join('');
  fillSeats();
  $('m-station').onclick = () => setMode('station'); $('m-seat').onclick = () => setMode('seat'); $('m-const').onclick = () => setMode('const');
  $('smap').onchange = () => { fillSeats(); setSeat(); }; $('sseat').onchange = setSeat; $('cons').onchange = setConst;
  $('fade').onchange = () => { compute(); draw(); };
  $('clear').onclick = () => { if (sel.mode === 'flip') setMode('station'); sel.station = -1; sel.seat = -1; sel.ac = -1; hiList = null; $('q').value = ''; $('results').innerHTML = ''; view.cx = FW / 2; view.cy = FH / 2; view.z = 1; refresh(false); };
  $('zreset').onclick = () => { view.cx = FW / 2; view.cy = FH / 2; view.z = 1; draw(); };
  const zoomBy = f => { view.z = Math.max(1, Math.min(60, view.z * f)); draw(); };
  $('zin').onclick = () => zoomBy(1.6); $('zout').onclick = () => zoomBy(1 / 1.6);
  document.querySelectorAll('#ptabs button').forEach(b => b.onclick = () => { document.querySelectorAll('#ptabs button').forEach(x => x.setAttribute('aria-pressed', x === b)); panels.forEach((p, j) => p.classList.toggle('on', j === +b.dataset.p)); layout(); });

  let qt = 0;
  $('q').oninput = () => { clearTimeout(qt); qt = setTimeout(async () => {
    const q = $('q').value.trim().toLowerCase(), ul = $('results');
    if (q.length < 3) { ul.innerHTML = ''; return; }
    ul.innerHTML = '<li><small style="padding:6px 10px;display:block">ಹುಡುಕಲಾಗುತ್ತಿದೆ…</small></li>'; await loadNames();
    if (!names) { ul.innerHTML = '<li><small style="padding:6px 10px;display:block">ಮತಗಟ್ಟೆಗಳ ಹೆಸರುಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗಲಿಲ್ಲ. ಸಂಪರ್ಕವನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.</small></li>'; return; }
    const out = [], parts = q.split(/\s+/);
    for (let i = 0; i < N && out.length < 40; i++) { const t = (names[i] + ' ' + acName[P.ac[i]].name + ' ' + acName[P.ac[i]].en).toLowerCase(); if (parts.every(w => t.includes(w))) out.push(i); }
    ul.innerHTML = out.length ? '' : '<li><small style="padding:6px 10px;display:block">ಯಾವ ಮತಗಟ್ಟೆಯೂ ಸಿಗಲಿಲ್ಲ. ಮತಗಟ್ಟೆ ಮತ್ತು ಊರಿನ ಹೆಸರನ್ನು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ, ಅಥವಾ ಹೆಸರಿನ ಚಿಕ್ಕ ಭಾಗವನ್ನು ಪ್ರಯತ್ನಿಸಿ.</small></li>';
    out.forEach(i => { const li = document.createElement('li'), b = document.createElement('button'); b.innerHTML = names[i].replace(/</g, '&lt;') + ' <small>· ' + acName[P.ac[i]].name + '</small>'; b.onclick = () => selectStation(i); li.appendChild(b); ul.appendChild(li); });
  }, 220); };

  // pan, zoom, hover, tap
  const ptrs = new Map(); let drag = null, pinch = 0, moved = 0;
  const rectOf = c => c.getBoundingClientRect();
  function nearest(p, mx, my) {
    const k = scaleOf(p), [w, h] = dims[p], fx = (mx - w / 2) / k + view.cx, fy = (my - h / 2) / k + view.cy, r = 10 / k;
    let best = -1, bd = r * r;
    for (let gx = Math.floor((fx - r) / cell); gx <= Math.floor((fx + r) / cell); gx++) for (let gy = Math.floor((fy - r) / cell); gy <= Math.floor((fy + r) / cell); gy++) {
      const l = grid.get(gx * 10000 + gy); if (!l) continue;
      for (const i of l) { const d = (X[i] - fx) ** 2 + (Y[i] - fy) ** 2; if (d < bd) { bd = d; best = i; } }
    }
    return best;
  }
  cvs.forEach((c, p) => {
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY }; moved = 0; pinch = 0; c.style.cursor = 'grabbing'; });
    c.addEventListener('pointermove', e => {
      const r = rectOf(c), mx = e.clientX - r.left, my = e.clientY - r.top;
      if (ptrs.has(e.pointerId)) {
        ptrs.set(e.pointerId, [e.clientX, e.clientY]);
        if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { view.z = Math.max(1, Math.min(60, view.z * d / pinch)); raf(); } pinch = d; moved = 9; }
        else if (drag) { const k = scaleOf(p); view.cx -= (e.clientX - drag.x) / k; view.cy -= (e.clientY - drag.y) / k; moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); drag = { x: e.clientX, y: e.clientY }; raf(); }
        $('tip').hidden = true; return;
      }
      const i = nearest(p, mx, my), tip = $('tip');
      if (i < 0) { tip.hidden = true; return; }
      if (!names) loadNames().then(() => { if (!tip.hidden) tip.dispatchEvent(new Event('x')); });
      tip.innerHTML = `<b>${names ? names[i].replace(/</g, '&lt;') : 'ಮತಗಟ್ಟೆ'}</b><br>ಈಗಿನ ಕ್ಷೇತ್ರ: ${acName[P.ac[i]].name}<br>${S[p].map}: ${seatLabel(p, i)}`;
      tip.style.left = Math.min(innerWidth - 270, e.clientX + 12) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; tip.hidden = false;
    });
    const up = e => { ptrs.delete(e.pointerId); pinch = 0; drag = ptrs.size ? drag : null; c.style.cursor = 'grab';
      if (moved < 6 && e.type === 'pointerup') { const r = rectOf(c), i = nearest(p, e.clientX - r.left, e.clientY - r.top); if (i >= 0) selectStation(i); } };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => { $('tip').hidden = true; });
    c.addEventListener('wheel', e => { e.preventDefault(); const r = rectOf(c), mx = e.clientX - r.left, my = e.clientY - r.top, k0 = scaleOf(p), [w, h] = dims[p];
      const fx = (mx - w / 2) / k0 + view.cx, fy = (my - h / 2) / k0 + view.cy; view.z = Math.max(1, Math.min(60, view.z * (e.deltaY < 0 ? 1.25 : 0.8)));
      const k1 = scaleOf(p); view.cx = fx - (mx - w / 2) / k1; view.cy = fy - (my - h / 2) / k1; raf(); }, { passive: false });
  });

  addEventListener('resize', layout);
  $('loading')?.remove(); compute(); layout(); info();
  if (window.LANG_PLACE) window.LANG_PLACE();
  fetch('booth-tool/flips.json').then(r => r.json()).then(f => { flips = f; fillFlips(); }).catch(() => {});    // the section stays hidden if the file cannot be read
})();
