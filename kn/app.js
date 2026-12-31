(async function () {
  const [D, KN, NAMES_EN] = await Promise.all(['data.json', 'kn/names.json', 'names336.json'].map(u => fetch(u).then(r => r.json())));
  const EN_OF = {};   // Kannada name -> English spellings, so the search box finds both
  [KN.district, KN.ls].forEach(m => Object.entries(m).forEach(([en, kn]) => { EN_OF[kn] = (EN_OF[kn] || '') + ' ' + en; }));
  D.acs.forEach(a => { a.en = a.name + ' ' + a.district + ' ' + a.ls; a.name = KN.ac[a.id]; a.district = KN.district[a.district.replace(/\s*\*\s*$/, '').trim()]; a.ls = KN.ls[a.ls]; });
  const ACS = D.acs, N = ACS.length;
  const idx = new Map(ACS.map((a, i) => [a.id, i]));
  const ADJ = ACS.map(a => a.adj.map(id => idx.get(id)).filter(x => x !== undefined));
  const TOT = ACS.reduce((s, a) => s + a.nda + a.inc, 0);
  const NDA_TOT = ACS.reduce((s, a) => s + a.nda, 0);
  const NDA_SHARE = NDA_TOT / TOT;
  const cleanD = s => (s || '').replace(/\s*\*\s*$/, '').trim();
  const fmtIN = n => n.toLocaleString('en-IN');
  const pct = (x, d = 1) => (100 * x).toFixed(d) + '%';

  const PLAN_LABELS = {
    current: '2024ರ ಗಡಿಗಳು · 28 ಕ್ಷೇತ್ರಗಳು',
    neutral28: '28 ಕ್ಷೇತ್ರಗಳು · ತಟಸ್ಥ ನಕ್ಷೆ',
    ndaS28: '28 ಕ್ಷೇತ್ರಗಳು · NDA ಸೂಕ್ಷ್ಮ',
    nda28: '28 ಕ್ಷೇತ್ರಗಳು · NDA ಸಮತೋಲಿತ',
    ndaR28: '28 ಕ್ಷೇತ್ರಗಳು · NDA ಉತ್ತರ ಕೇಂದ್ರಿತ',
    ndaC28: '28 ಕ್ಷೇತ್ರಗಳು · NDA ಗರಿಷ್ಠ',
    inc28: '28 ಕ್ಷೇತ್ರಗಳು · INC ಸಮತೋಲಿತ',
    incS28: '28 ಕ್ಷೇತ್ರಗಳು · INC ಸೂಕ್ಷ್ಮ',
    incR28: '28 ಕ್ಷೇತ್ರಗಳು · INC ದಕ್ಷಿಣ ಕೇಂದ್ರಿತ',
    incC28: '28 ಕ್ಷೇತ್ರಗಳು · INC ಗರಿಷ್ಠ',
    neutral: '42 ಕ್ಷೇತ್ರಗಳು · ತಟಸ್ಥ ನಕ್ಷೆ',
    ndaS: '42 ಕ್ಷೇತ್ರಗಳು · NDA ಸೂಕ್ಷ್ಮ',
    nda: '42 ಕ್ಷೇತ್ರಗಳು · NDA ಸಮತೋಲಿತ',
    ndaR: '42 ಕ್ಷೇತ್ರಗಳು · NDA ಉತ್ತರ ಕೇಂದ್ರಿತ',
    ndaC: '42 ಕ್ಷೇತ್ರಗಳು · NDA ಗರಿಷ್ಠ',
    inc: '42 ಕ್ಷೇತ್ರಗಳು · INC ಸಮತೋಲಿತ',
    incS: '42 ಕ್ಷೇತ್ರಗಳು · INC ಸೂಕ್ಷ್ಮ',
    incR: '42 ಕ್ಷೇತ್ರಗಳು · INC ದಕ್ಷಿಣ ಕೇಂದ್ರಿತ',
    incC: '42 ಕ್ಷೇತ್ರಗಳು · INC ಗರಿಷ್ಠ',
    custom: '42 ಕ್ಷೇತ್ರಗಳು · ನಿಮ್ಮ ಬದಲಾವಣೆಗಳು'
  };
  const plans = { ...D.plans };
  plans.custom = null;

  // Bengaluru inset bounds
  const BLR = new Set(['Bangalore North', 'Bangalore Central', 'Bangalore South'].map(x => KN.ls[x]));
  const blrAcs = ACS.filter(a => BLR.has(a.ls));
  const bx0 = Math.min(...blrAcs.map(a => a.cx)) - 8, bx1 = Math.max(...blrAcs.map(a => a.cx)) + 8;
  const by0 = Math.min(...blrAcs.map(a => a.cy)) - 8, by1 = Math.max(...blrAcs.map(a => a.cy)) + 8;
  const inBlr = (x, y) => x > bx0 && x < bx1 && y > by0 && y < by1;

  function analyse(plan) {
    const K = Math.max(...plan) + 1;
    const seats = Array.from({ length: K }, (_, k) => ({ k, acs: [], nda: 0, inc: 0, x: 0, y: 0, dist: {} }));
    plan.forEach((k, i) => {
      const s = seats[k], a = ACS[i];
      s.acs.push(i); s.nda += a.nda; s.inc += a.inc; s.x += a.cx; s.y += a.cy;
      const d = cleanD(a.district); s.dist[d] = (s.dist[d] || 0) + a.nda + a.inc;
    });
    const live = seats.filter(s => s.acs.length);
    const ideal = TOT / live.length;
    let wN = 0, wI = 0, spread = 0, maxDev = 0;
    live.forEach(s => {
      s.x /= s.acs.length; s.y /= s.acs.length;
      s.tot = s.nda + s.inc; s.share = s.nda / s.tot;
      s.win = s.nda > s.inc ? 'nda' : 'inc';
      s.margin = Math.abs(s.nda - s.inc) / s.tot;
      s.winShare = Math.max(s.share, 1 - s.share);
      s.packed = s.winShare >= 0.60; s.narrow = s.margin < 0.05;
      s.dev = (s.tot - ideal) / ideal; maxDev = Math.max(maxDev, Math.abs(s.dev));
      s.name = Object.entries(s.dist).sort((a, b) => b[1] - a[1])[0][0];
      const half = s.tot / 2;
      if (s.win === 'nda') { wN += s.nda - half; wI += s.inc; } else { wI += s.inc - half; wN += s.nda; }
      spread += s.acs.reduce((m, i) => m + Math.hypot(ACS[i].cx - s.x, ACS[i].cy - s.y), 0) / s.acs.length;
    });
    // number seats north to south, west to east
    [...live].sort((a, b) => (Math.round(a.y / 70) - Math.round(b.y / 70)) || (a.x - b.x)).forEach((s, n) => s.no = n + 1);
    // seat adjacency + greedy colouring for distinguishable tones
    const nb = seats.map(() => new Set());
    plan.forEach((k, i) => ADJ[i].forEach(j => { if (plan[j] !== k) nb[k].add(plan[j]); }));
    const tone = new Array(K).fill(-1);
    [...live].sort((a, b) => nb[b.k].size - nb[a.k].size).forEach(s => {
      const used = new Set([...nb[s.k]].filter(t => seats[t].win === s.win).map(t => tone[t]));
      let t = 0; while (used.has(t) && t < 3) t++; tone[s.k] = t;
    });
    live.forEach(s => s.tone = tone[s.k]);
    const shares = live.map(s => s.share).sort((a, b) => a - b);
    const med = shares.length % 2 ? shares[(shares.length - 1) / 2] : (shares[shares.length / 2 - 1] + shares[shares.length / 2]) / 2;
    const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
    const nN = live.filter(s => s.win === 'nda').length;
    return {
      K: live.length, seats, live, nN, nI: live.length - nN, ideal, maxDev,
      eg: (wN - wI) / TOT,               // >0: NDA wastes more => tilts to INC
      mm: med - mean,                    // >0: tilts to NDA
      packedN: live.filter(s => s.packed && s.win === 'nda').length,
      packedI: live.filter(s => s.packed && s.win === 'inc').length,
      narrow: live.filter(s => s.narrow).length,
      spreadKm: spread / live.length * D.kmpx
    };
  }

  // ---------- map view ----------
  const SVGNS = 'http://www.w3.org/2000/svg';
  let uid = 0;
  function el(tag, attrs, parent) {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function buildSvg(vb, cls) {
    const id = 'h' + (uid++);
    const svg = el('svg', { viewBox: vb, class: cls, role: 'img' });
    const defs = el('defs', {}, svg);
    const pat = el('pattern', { id, width: 3, height: 3, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { width: 1.1, height: 3, style: 'fill:var(--hatch)' }, pat);
    const gA = el('g', {}, svg), gH = el('g', {}, svg), gL = el('g', {}, svg);
    const paths = ACS.map((a, i) => { const p = el('path', { d: a.d, class: 'ac' }, gA); p.dataset.i = i; return p; });
    const hats = ACS.map(a => el('path', { d: a.d, class: 'hat', style: `fill:url(#${id})`, visibility: 'hidden' }, gH));
    return { svg, paths, hats, gL };
  }

  const tip = document.getElementById('tip');
  function showTip(ev, html) {
    tip.innerHTML = html; tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  const hideTip = () => { tip.hidden = true; };

  function makePanel(root, side, initial) {
    root.innerHTML = `
      <div class="panel-head">
        <span class="tag">${side === 'A' ? 'ಮೊದಲು' : 'ನಂತರ'}</span>
        <select id="sel${side}" aria-label="${side === 'A' ? 'ಮೊದಲಿನ' : 'ನಂತರದ'} ನಕ್ಷೆ">
          ${Object.entries(PLAN_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
        </select>
      </div>
      <div class="score" id="score${side}"></div>
      <div class="seatstrip" id="strip${side}" aria-hidden="true"></div>
      <div class="mapbox" id="map${side}"></div>
      <div class="legend"><span><i style="background:var(--nda-3)"></i>NDA (ಬಿಜೆಪಿ + ಜೆಡಿಎಸ್)</span><span><i style="background:var(--inc-3)"></i>INC (+ ಮಿತ್ರಪಕ್ಷಗಳು)</span><span><i class="h"></i>ತುಂಬಿಸಿದ ಕ್ಷೇತ್ರ</span><span>ಛಾಯೆಗಳು ನೆರೆಯ ಕ್ಷೇತ್ರಗಳನ್ನು ಬೇರ್ಪಡಿಸುತ್ತವೆ</span></div>
      <div class="pickcard" id="pick${side}" aria-live="polite"><p class="small">ವಿವರ ನೋಡಲು ನಕ್ಷೆಯಲ್ಲಿ ಒಂದು ಕ್ಷೇತ್ರದ ಮೇಲೆ, ಅಥವಾ ಕೆಳಗಿನ ಕ್ಷೇತ್ರ ಪಟ್ಟಿಯ ಸಾಲಿನ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.</p></div>
      ${side === 'B' ? `<div class="editbar" id="editbar">
        <div class="row"><button id="editBtn" class="primary">ಈ ನಕ್ಷೆಯನ್ನು ನೀವೇ ಬದಲಿಸಿ</button><button id="resetBtn" hidden>ತಟಸ್ಥ ನಕ್ಷೆಯಿಂದ ಮತ್ತೆ ಆರಂಭಿಸಿ</button></div>
        <span class="editmsg" id="editMsg">ಇಲ್ಲಿರುವ ನಕ್ಷೆಯ ಪ್ರತಿಯಲ್ಲಿ ನೀವು ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳನ್ನು ಒಂದು ಲೋಕಸಭಾ ಕ್ಷೇತ್ರದಿಂದ ಇನ್ನೊಂದಕ್ಕೆ ಸರಿಸಬಹುದು.</span></div>` : ''}
      <div class="metrics" id="met${side}"></div>`;
    const sel = root.querySelector('select'); sel.value = initial;
    const mapbox = root.querySelector('.mapbox');
    const main = buildSvg(`0 0 ${D.W} ${D.H}`, 'main');
    mapbox.appendChild(main.svg);
    const insetBox = document.createElement('div'); insetBox.className = 'inset';
    insetBox.innerHTML = '<span class="cap">ಬೆಂಗಳೂರು</span>';
    const ins = buildSvg(`${bx0} ${by0 - 6} ${bx1 - bx0} ${by1 - by0 + 6}`, '');
    insetBox.appendChild(ins.svg); mapbox.appendChild(insetBox);
    // marker on main map for inset area
    el('rect', { x: bx0, y: by0, width: bx1 - bx0, height: by1 - by0, style: 'fill:none;stroke:var(--ink);stroke-width:.8;stroke-dasharray:2 2' }, main.svg);
    const P = { side, sel, views: [main, ins], an: null, key: initial, hlSeat: null, selSeat: null, pick: null };
    sel.addEventListener('change', () => { setPlan(P, sel.value); });
    [main, ins].forEach(v => {
      v.svg.addEventListener('pointermove', ev => {
        const t = ev.target; if (!t.classList || !t.classList.contains('ac')) { hideTip(); hover(P, null); return; }
        const i = +t.dataset.i, a = ACS[i], s = P.an.seats[planOf(P)[i]];
        hover(P, s.k);
        showTip(ev, `<b>${a.name}</b> <span class="mono">ಸಂಖ್ಯೆ ${a.id}</span><br>${cleanD(a.district)} ಜಿಲ್ಲೆ · ಈಗಿನ ಲೋಕಸಭಾ ಕ್ಷೇತ್ರ: ${a.ls}<br>
          <span class="mono">NDA ${fmtIN(a.nda)} · INC ${fmtIN(a.inc)}</span><hr style="border:0;border-top:1px solid currentColor;opacity:.3;margin:6px 0">
          ಕ್ಷೇತ್ರ ${s.no} (${s.name}): <b>${s.win.toUpperCase()}</b>ಗೆ ${pct(s.margin)} ಮುನ್ನಡೆ<br><span class="mono">NDA ${pct(s.share)} · ${s.acs.length} ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳು · ಗಾತ್ರ ${s.dev >= 0 ? '+' : ''}${pct(s.dev)}</span>`);
      });
      v.svg.addEventListener('pointerleave', () => { hideTip(); hover(P, null); });
      v.svg.addEventListener('click', ev => {
        const t = ev.target;
        if (!t.classList || !t.classList.contains('ac')) { if (!(P.side === 'B' && editing)) pickSeat(P, null); return; }
        if (P.side === 'B' && editing) editClick(+t.dataset.i);
        else { const k = planOf(P)[+t.dataset.i]; pickSeat(P, P.pick === k ? null : k); }
      });
    });
    return P;
  }
  const planOf = P => plans[P.key];

  function hover(P, k) {
    const eff = k !== null ? k : P.pick;
    if (P.hlSeat === eff) return; P.hlSeat = eff;
    P.views.forEach(v => {
      v.svg.classList.toggle('dim', eff !== null);
      v.paths.forEach((p, i) => p.classList.toggle('hl', eff !== null && planOf(P)[i] === eff));
    });
  }
  function pickSeat(P, k) {
    P.pick = k; P.hlSeat = undefined; hover(P, null);
    const card = document.getElementById('pick' + P.side);
    if (k === null || !P.an.seats[k]) { P.pick = null; hover(P, null); card.innerHTML = '<p class="small">ವಿವರ ನೋಡಲು ನಕ್ಷೆಯಲ್ಲಿ ಒಂದು ಕ್ಷೇತ್ರದ ಮೇಲೆ, ಅಥವಾ ಕೆಳಗಿನ ಕ್ಷೇತ್ರ ಪಟ್ಟಿಯ ಸಾಲಿನ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.</p>'; return; }
    const s = P.an.seats[k], dists = [...new Set(s.acs.map(i => cleanD(ACS[i].district)))];
    card.innerHTML = `<h4>ಕ್ಷೇತ್ರ ${s.no} · ${s.name} <span class="small">· ${PLAN_LABELS[P.key]}</span></h4>
      <span><b class="w-${s.win}">${s.win === 'nda' ? 'NDA' : 'INC'}</b>ಗೆ ${pct(s.margin)} ಅಂತರದ ಗೆಲುವು${s.packed ? ' (ತುಂಬಿಸಿದ ಕ್ಷೇತ್ರ)' : ''} · NDA ${fmtIN(s.nda)}, INC ${fmtIN(s.inc)}</span>
      <span>ಸುಮಾರು ${(s.tot * 1.46 / 1e5).toFixed(1)} ಲಕ್ಷ ನೋಂದಾಯಿತ ಮತದಾರರು (${(s.tot / 1e5).toFixed(1)} ಲಕ್ಷ NDA + INC ಮತಗಳು) · ಸರಾಸರಿ ಕ್ಷೇತ್ರಕ್ಕೆ ಹೋಲಿಸಿದರೆ ಗಾತ್ರ ${s.dev >= 0 ? '+' : ''}${pct(s.dev)} · ${dists.join(', ')}</span>
      <span>${s.acs.length} ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳು: ${[...s.acs].sort((a, b) => ACS[a].name.localeCompare(ACS[b].name)).map(i => `${ACS[i].name} <span class="mono small">${pct(ACS[i].nda / (ACS[i].nda + ACS[i].inc), 0)} NDA</span>`).join(', ')}</span>`;
  }

  function render(P) {
    const plan = planOf(P); const an = analyse(plan); P.an = an;
    P.views.forEach((v, vi) => {
      v.paths.forEach((p, i) => {
        const s = an.seats[plan[i]];
        p.style.fill = `var(--${s.win}-${s.tone + 1})`;
        p.classList.toggle('sel', P.selSeat !== null && plan[i] === P.selSeat);
      });
      v.hats.forEach((h, i) => h.setAttribute('visibility', an.seats[plan[i]].packed ? 'visible' : 'hidden'));
      v.gL.innerHTML = '';
      an.live.forEach(s => {
        const inside = inBlr(s.x, s.y);
        if ((vi === 0 && !inside) || (vi === 1 && inside)) {
          const t = el('text', { x: s.x, y: s.y, class: 'seatlabel' }, v.gL); t.textContent = s.no;
        }
      });
    });
    const root = P.sel.closest('.panel');
    root.querySelector(`#score${P.side}`).innerHTML = `
      <div><span class="n nda">${an.nN}</span><span class="lbl">NDA ಸ್ಥಾನಗಳು · ${pct(an.nN / an.K, 0)}</span></div>
      <div><span class="n inc">${an.nI}</span><span class="lbl">INC ಸ್ಥಾನಗಳು · ${pct(an.nI / an.K, 0)}</span></div>
      <div><span class="n" style="color:var(--muted)">${pct(NDA_SHARE, 1)}</span><span class="lbl">ಎರಡು ಪಕ್ಷಗಳ ಮತಗಳಲ್ಲಿ NDA ಪಾಲು (ಬದಲಾಗಿಲ್ಲ)</span></div>`;
    root.querySelector(`#strip${P.side}`).innerHTML = [...an.live].sort((a, b) => b.share - a.share)
      .map(s => `<i style="background:var(--${s.win}-3)"></i>`).join('');
    const egSeats = Math.abs(an.eg) * an.K;
    const egFav = an.eg > 0 ? 'INC' : 'NDA';
    const mmFav = an.mm > 0 ? 'NDA' : 'INC';
    const tolBad = an.maxDev > D.tol + 1e-9;
    root.querySelector(`#met${P.side}`).innerHTML = [
      ['ದಕ್ಷತೆಯ ಅಂತರ (efficiency gap)', `${pct(Math.abs(an.eg))} → ${egFav}`, Math.abs(an.eg) > 0.07, `ಸುಮಾರು ${egSeats.toFixed(1)} ಸ್ಥಾನಗಳಷ್ಟು ಅನುಕೂಲ. 7% ಮೀರಿದರೆ ಸಾಮಾನ್ಯವಾಗಿ ಎಚ್ಚರಿಕೆಯ ಗೆರೆ ಎನ್ನುತ್ತಾರೆ.`],
      ['ಸರಾಸರಿ–ಮಧ್ಯಾಂಕ ಅಂತರ', `${(Math.abs(an.mm) * 100).toFixed(1)} ಅಂಶ → ${mmFav}`, Math.abs(an.mm) > 0.03, 'ಸಾಮಾನ್ಯ ಕ್ಷೇತ್ರವು ರಾಜ್ಯದ ಸರಾಸರಿಯಿಂದ ಎಷ್ಟು ದೂರವಿದೆ.'],
      ['ತುಂಬಿಸಿದ ಕ್ಷೇತ್ರಗಳು', `${an.packedN} NDA · ${an.packedI} INC`, false, 'ಗೆದ್ದವರು ಎರಡು ಪಕ್ಷಗಳ ಮತಗಳಲ್ಲಿ 60% ಅಥವಾ ಹೆಚ್ಚು ಪಡೆದಿದ್ದಾರೆ.'],
      ['5 ಅಂಶಕ್ಕಿಂತ ಕಡಿಮೆ ಅಂತರದ ಕ್ಷೇತ್ರಗಳು', `${an.narrow}`, false, 'ಸಣ್ಣ ಮತ ಪಲ್ಲಟದಿಂದ ಬದಲಾಗಬಹುದಾದ ಕ್ಷೇತ್ರಗಳು.'],
      ['ಗಾತ್ರದ ಅತಿ ದೊಡ್ಡ ವ್ಯತ್ಯಾಸ', `${pct(an.maxDev, 0)}`, tolBad, `ಸರಾಸರಿ ಕ್ಷೇತ್ರ ಗಾತ್ರದಿಂದ ಅತಿ ದೊಡ್ಡ ವ್ಯತ್ಯಾಸ, ಚಲಾವಣೆಯಾದ ಮತಗಳಲ್ಲಿ. ಹೊಸ ನಕ್ಷೆಗಳ ನಿಯಮ ±${pct(D.tol, 0)}.`],
      ['ಕ್ಷೇತ್ರದ ಸರಾಸರಿ ಹರವು', `${an.spreadKm.toFixed(0)} ಕಿ.ಮೀ.`, false, 'ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರದಿಂದ ಲೋಕಸಭಾ ಕ್ಷೇತ್ರದ ಕೇಂದ್ರಕ್ಕೆ ಸರಾಸರಿ ದೂರ. ಕಡಿಮೆ ಇದ್ದಷ್ಟೂ ಅಡಕವಾಗಿದೆ.']
    ].map(([k, v, bad, t]) => `<div class="metric" title="${t}"><span class="k">${k}</span><span class="v${bad ? ' bad' : ''}">${v}</span></div>`).join('');
    pickSeat(P, P.pick);   // refresh the selected seat's highlight and card (seats can change while editing)
  }

  function setPlan(P, key) {
    if (key === 'custom' && !plans.custom) plans.custom = plans.neutral.slice();
    P.key = key; P.sel.value = key; P.selSeat = null; P.pick = null;
    if (P.side === 'B' && key !== 'custom' && editing) stopEdit();
    render(P); updateAll();
  }

  // ---------- editor ----------
  let editing = false;
  function startEdit() {
    plans.custom = plans[B.key].slice();
    editing = true; B.selSeat = null;
    setPlan(B, 'custom'); editing = true;
    document.getElementById('editBtn').textContent = 'ಬದಲಾವಣೆ ನಿಲ್ಲಿಸಿ';
    document.getElementById('resetBtn').hidden = false;
    msg('ಒಂದು ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರದ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ ಅದರ ಲೋಕಸಭಾ ಕ್ಷೇತ್ರವನ್ನು ಆರಿಸಿ. ನಂತರ ನೆರೆಯ ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರದ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ ಅದನ್ನು ಆ ಲೋಕಸಭಾ ಕ್ಷೇತ್ರಕ್ಕೆ ಸೇರಿಸಿ.');
  }
  function stopEdit() {
    editing = false; B.selSeat = null;
    document.getElementById('editBtn').textContent = 'ಈ ನಕ್ಷೆಯನ್ನು ನೀವೇ ಬದಲಿಸಿ';
    document.getElementById('resetBtn').hidden = true;
    msg('ನೀವು ಬದಲಿಸಿದ ನಕ್ಷೆ “42 ಕ್ಷೇತ್ರಗಳು · ನಿಮ್ಮ ಬದಲಾವಣೆಗಳು” ಎಂಬಲ್ಲಿ ಇರುತ್ತದೆ.');
  }
  function msg(t, bad) { const m = document.getElementById('editMsg'); m.textContent = t; m.classList.toggle('bad', !!bad); }
  function contiguousWithout(plan, k, skip) {
    const mem = []; plan.forEach((kk, i) => { if (kk === k && i !== skip) mem.push(i); });
    if (!mem.length) return false;
    const set = new Set(mem), seen = new Set([mem[0]]), st = [mem[0]];
    while (st.length) { const v = st.pop(); ADJ[v].forEach(w => { if (set.has(w) && !seen.has(w)) { seen.add(w); st.push(w); } }); }
    return seen.size === mem.length;
  }
  function editClick(i) {
    const plan = plans.custom, k = plan[i];
    if (B.selSeat === null || B.selSeat === k) {
      B.selSeat = B.selSeat === k ? null : k; render(B); updateAll();
      if (B.selSeat !== null) { const s = B.an.seats[k]; msg(`ಕ್ಷೇತ್ರ ${s.no} (${s.name}) ಆಯ್ಕೆಯಾಗಿದೆ. ಈಗ ಅದರ ಪಕ್ಕದ ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರದ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.`); }
      else msg('ಲೋಕಸಭಾ ಕ್ಷೇತ್ರವನ್ನು ಆರಿಸಲು ಒಂದು ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರದ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.');
      return;
    }
    const target = B.selSeat;
    if (!ADJ[i].some(j => plan[j] === target)) { msg(`${ACS[i].name} ಆಯ್ಕೆ ಮಾಡಿದ ಕ್ಷೇತ್ರಕ್ಕೆ ಹೊಂದಿಕೊಂಡಿಲ್ಲ. ಪ್ರತಿ ಕ್ಷೇತ್ರವೂ ಒಂದೇ ತುಂಡಾಗಿರಬೇಕು.`, true); return; }
    if (!contiguousWithout(plan, k, i)) { msg(`${ACS[i].name} ಅನ್ನು ಸರಿಸಿದರೆ ಅದರ ಈಗಿನ ಲೋಕಸಭಾ ಕ್ಷೇತ್ರ ಎರಡು ತುಂಡಾಗುತ್ತದೆ ಅಥವಾ ಖಾಲಿಯಾಗುತ್ತದೆ.`, true); return; }
    plan[i] = target; render(B); updateAll();
    const sT = B.an.seats[target], sF = B.an.seats[k];
    const over = [sT, sF].filter(s => Math.abs(s.dev) > D.tol);
    msg(`${ACS[i].name} ಅನ್ನು ಸರಿಸಲಾಗಿದೆ. ಈಗ ಕ್ಷೇತ್ರ ${sT.no}ರಲ್ಲಿ ${sT.win.toUpperCase()}ಗೆ ${pct(sT.margin)} ಮುನ್ನಡೆ; ಕ್ಷೇತ್ರ ${sF.no}ರಲ್ಲಿ ${sF.win.toUpperCase()}ಗೆ ${pct(sF.margin)} ಮುನ್ನಡೆ.` +
        (over.length ? ` ಕ್ಷೇತ್ರ ${over.map(s => s.no).join(' ಮತ್ತು ')} ಈಗ ±10% ಗಾತ್ರದ ನಿಯಮದಿಂದ ಹೊರಗಿದೆ.` : ''), over.length > 0);
  }

  // ---------- shared views ----------
  function updateVerdict() {
    const a = A.an, b = B.an;
    document.getElementById('verdict').innerHTML = `
      <span class="big"><span style="color:var(--nda)">NDA ${a.nN}</span>/${a.K}</span>
      <span class="arrow">→</span>
      <span class="big"><span style="color:var(--nda)">NDA ${b.nN}</span>/${b.K}</span>
      <span class="small">${PLAN_LABELS[A.key]} → ${PLAN_LABELS[B.key]}</span>
      <span class="same">ಎರಡೂ ನಕ್ಷೆಗಳಲ್ಲಿ ಎರಡು ಪಕ್ಷಗಳ ಅದೇ ${fmtIN(TOT)} ಮತಗಳು: NDA ${pct(NDA_SHARE)}, INC ${pct(1 - NDA_SHARE)}. ಗಡಿಗಳು ಮಾತ್ರ ಬೇರೆ. INC ಸ್ಥಾನಗಳು: ${a.nI} → ${b.nI}.</span>`;
  }

  function updateSeatList() {
    [['A', 'nda'], ['B', 'inc']].forEach(([side, def]) => {
      const sel = document.getElementById('slSel' + side);
      if (!sel.options.length) {
        sel.innerHTML = Object.entries(PLAN_LABELS).filter(([k]) => k !== 'custom')
          .map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
        sel.value = def;
        sel.addEventListener('change', () => renderSeatList(side, sel.value));
      }
      renderSeatList(side, sel.value);
    });
  }
  function renderSeatList(side, key) {
    if (!plans[key]) return;
    const an = analyse(plans[key]);
    const ne = analyse(plans[an.K === 28 ? 'neutral28' : 'neutral']);
    const sumWin = p => an.live.filter(s => s.win === p);
    const avg = arr => arr.length ? arr.reduce((m, s) => m + s.winShare, 0) / arr.length : 0;
    document.getElementById('seatSum' + side).innerHTML = `
      <div class="score">
        <div><span class="n nda">${an.nN}</span><span class="lbl">NDA (ತಟಸ್ಥ ನಕ್ಷೆ: ${ne.nN})</span></div>
        <div><span class="n inc">${an.nI}</span><span class="lbl">INC (ತಟಸ್ಥ ನಕ್ಷೆ: ${ne.nI})</span></div>
      </div>
      <p class="small">NDA ಸರಾಸರಿ ${pct(avg(sumWin('nda')), 0)} ಮತಗಳೊಂದಿಗೆ, INC ${pct(avg(sumWin('inc')), 0)} ಮತಗಳೊಂದಿಗೆ ಗೆಲ್ಲುತ್ತದೆ. ತುಂಬಿಸಿದ ಕ್ಷೇತ್ರಗಳು ${an.packedN + an.packedI}; 5 ಅಂಶಕ್ಕಿಂತ ಕಡಿಮೆ ಅಂತರದವು ${an.narrow}. ದಕ್ಷತೆಯ ಅಂತರ ${pct(Math.abs(an.eg))} → ${an.eg > 0 ? 'INC' : 'NDA'}.</p>`;
    const box = document.getElementById('seatlist' + side);
    const rows = [...an.live].sort((x, y) => y.share - x.share).map(s => `
      <div class="seatrow" tabindex="0" data-k="${s.k}">
        <span class="num">#${s.no}</span>
        <span class="nm" title="${s.acs.map(i => ACS[i].name).join(', ')}">${s.name}</span>
        <span class="num small" title="ಅಂದಾಜು ನೋಂದಾಯಿತ ಮತದಾರರು (NDA + INC ಮತಗಳು × 1.46)">≈${(s.tot * 1.46 / 1e5).toFixed(1)} ಲಕ್ಷ</span>
        <span class="bar" aria-label="NDA ${pct(s.share)}"><b style="width:${(s.share * 100).toFixed(1)}%"></b></span>
        ${s.packed ? '<span class="pill packed">ತುಂಬಿಸಿದ್ದು</span>' : s.narrow ? '<span class="pill narrow">ಅಲ್ಪ ಅಂತರ</span>' : `<span class="num small">${pct(s.share, 0)}</span>`}
      </div>`).join('');
    box.innerHTML = rows;
    box.querySelectorAll('.seatrow').forEach(r => {
      const k = +r.dataset.k;
      const on = () => { if (B.key === key) hover(B, k); }, off = () => { if (B.key === key) hover(B, null); };
      r.addEventListener('mouseenter', on); r.addEventListener('focus', on);
      r.addEventListener('mouseleave', off); r.addEventListener('blur', off);
      const go = () => {   // select this seat on a map panel that shows this plan (the After panel by default)
        const P = A.key === key ? A : B;
        if (P.key !== key) setPlan(P, key);
        pickSeat(P, k); document.getElementById('map' + P.side).scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
      r.addEventListener('click', go); r.addEventListener('keydown', ev => { if (ev.key === 'Enter') go(); });
      r.style.cursor = 'pointer';
    });
  }

  function updateExamples() {
    const an = analyse(plans.nda), ai = analyse(plans.inc), ne = analyse(plans.neutral);
    const packedN = ai.live.filter(s => s.win === 'nda' && s.packed).sort((a, b) => b.winShare - a.winShare);
    const wasted = packedN.reduce((m, s) => m + s.nda - s.tot / 2, 0);
    document.getElementById('exPack').innerHTML = packedN.length ?
      `<b>ಈ ಪ್ರಯೋಗದಲ್ಲಿ:</b> INCಗೆ ಅನುಕೂಲವಾದ ನಕ್ಷೆಯು NDA ಮತದಾರರನ್ನು ${packedN.length} ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ತುಂಬಿಸುತ್ತದೆ; ಅವುಗಳನ್ನು NDA 60–${Math.round(100 * packedN[0].winShare)}% ಮತಗಳೊಂದಿಗೆ ಗೆಲ್ಲುತ್ತದೆ. ಗೆಲ್ಲಲು ಬೇಕಾದದ್ದಕ್ಕಿಂತ ಹೆಚ್ಚಿನ ಸುಮಾರು ${(wasted / 1e5).toFixed(1)} ಲಕ್ಷ NDA ಮತಗಳು ಅಲ್ಲಿ ವ್ಯರ್ಥವಾಗುತ್ತವೆ. INC ಸ್ಥಾನಗಳು ತಟಸ್ಥ ನಕ್ಷೆಯ ${ne.nI}ರಿಂದ ${ai.nI}ಕ್ಕೆ ಏರುತ್ತವೆ.` : '';
    const cracked = an.live.filter(s => s.win === 'nda' && s.share >= 0.52 && s.share < 0.575);
    document.getElementById('exCrack').innerHTML =
      `<b>ಈ ಪ್ರಯೋಗದಲ್ಲಿ:</b> NDAಗೆ ಅನುಕೂಲವಾದ ನಕ್ಷೆಯು INCಯನ್ನು ${cracked.length} ಕ್ಷೇತ್ರಗಳಲ್ಲಿ 43–48% ಮತಗಳಲ್ಲಿ ನಿಲ್ಲಿಸುತ್ತದೆ: ಎಲ್ಲೆಡೆ ಹತ್ತಿರ, ಎಲ್ಲಿಯೂ ಗೆಲುವಿಲ್ಲ. NDA ಸ್ಥಾನಗಳು ತಟಸ್ಥ ನಕ್ಷೆಯ ${ne.nN}ರಿಂದ ${an.nN}ಕ್ಕೆ ಏರುತ್ತವೆ. INC ಉಳಿದ ${an.nI} ಸ್ಥಾನಗಳನ್ನು ಸರಾಸರಿ ${pct(an.live.filter(s => s.win === 'inc').reduce((m, s) => m + s.winShare, 0) / an.nI, 0)} ಮತಗಳೊಂದಿಗೆ ಗೆಲ್ಲುತ್ತದೆ.`;
  }

  const KEYS = {
    28: { neutral: 'neutral28', nda: 'nda28', inc: 'inc28', ndaS: 'ndaS28', ndaR: 'ndaR28', ndaC: 'ndaC28', incS: 'incS28', incR: 'incR28', incC: 'incC28' },
    42: { neutral: 'neutral', nda: 'nda', inc: 'inc', ndaS: 'ndaS', ndaR: 'ndaR', ndaC: 'ndaC', incS: 'incS', incR: 'incR', incC: 'incC' }
  };
  const VAR = {
    ndaS: { fav: 'nda', short: 'NDA · ಸೂಕ್ಷ್ಮ' }, nda: { fav: 'nda', short: 'NDA · ಸಮತೋಲಿತ' },
    ndaR: { fav: 'nda', short: 'NDA · ಉತ್ತರ ಕೇಂದ್ರಿತ' }, ndaC: { fav: 'nda', short: 'NDA · ಗರಿಷ್ಠ' },
    incS: { fav: 'inc', short: 'INC · ಸೂಕ್ಷ್ಮ' }, inc: { fav: 'inc', short: 'INC · ಸಮತೋಲಿತ' },
    incR: { fav: 'inc', short: 'INC · ದಕ್ಷಿಣ ಕೇಂದ್ರಿತ' }, incC: { fav: 'inc', short: 'INC · ಗರಿಷ್ಠ' }
  };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // ACs that end up outside their best-matching neutral seat (greedy overlap matching)
  function movedFrom(pA, pB) {
    const ov = new Map();
    pA.forEach((a, i) => { const k = a + ':' + pB[i]; ov.set(k, (ov.get(k) || 0) + 1); });
    const pairs = [...ov.entries()].map(([k, c]) => [...k.split(':').map(Number), c]).sort((x, y) => y[2] - x[2]);
    const ua = new Set(), ub = new Set(); let kept = 0;
    pairs.forEach(([a, b, c]) => { if (!ua.has(a) && !ub.has(b)) { ua.add(a); ub.add(b); kept += c; } });
    return pA.length - kept;
  }
  function breakEven(ne, ti, fav) {
    const at = (an, sw) => an.live.filter(s => ((fav === 'nda' ? s.share : 1 - s.share) + sw / 100) > 0.5).length;
    if (at(ti, 0) <= at(ne, 0)) return null;
    for (let sw = 0; sw >= -15; sw -= 0.5) if (at(ti, sw) <= at(ne, sw)) return Math.abs(sw);
    return 15;
  }
  function segToggle(id, initial, onChange) {
    const box = document.getElementById(id);
    const set = v => { box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === String(v))); onChange(isNaN(+v) ? v : +v); };
    box.querySelectorAll('button').forEach(b => b.addEventListener('click', () => set(b.dataset.f)));
    set(initial);
  }

  // ---------- strategies for each side (same four rule sets) ----------
  const STRATS = {
    nda: [
      ['ndaS', 'ಸೂಕ್ಷ್ಮ', 'ಗಡಿಗಳು ಬಹುತೇಕ ತಟಸ್ಥ ನಕ್ಷೆಯಷ್ಟೇ ಅಚ್ಚುಕಟ್ಟಾಗಿವೆ; ಗಡಿಯ ಉದ್ದ ಹೆಚ್ಚೆಂದರೆ 5% ಜಾಸ್ತಿ. ನಿಕಟ ಸ್ಪರ್ಧೆಯ ಕ್ಷೇತ್ರಗಳ ಅಂಚಿನಲ್ಲಿರುವ ಕೆಲವು ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳು ಮಾತ್ರ ಕೈ ಬದಲಿಸುತ್ತವೆ. ಇಷ್ಟು ಸಣ್ಣ ವಾಲಿಕೆಯನ್ನು ಗುರುತಿಸುವುದು ಅತ್ಯಂತ ಕಷ್ಟ.'],
      ['nda', 'ಸಮತೋಲಿತ', 'ಗಡಿಗಳು ತಟಸ್ಥ ನಕ್ಷೆಗಿಂತ 25% ವರೆಗೆ ಹೆಚ್ಚು ಅಂಕುಡೊಂಕಾಗಿರಬಹುದು. ಈ ಪುಟದ ಉಳಿದ ಭಾಗಗಳಲ್ಲಿ ಬಳಸಿರುವ NDA ನಕ್ಷೆ ಇದೇ.'],
      ['ndaR', 'ಉತ್ತರ ಕೇಂದ್ರಿತ', 'ದಕ್ಷಿಣದ ವಿಭಾಗಗಳನ್ನು ಮುಟ್ಟುವ ಪ್ರತಿ ಕ್ಷೇತ್ರವನ್ನೂ ತಟಸ್ಥ ನಕ್ಷೆಯಲ್ಲಿದ್ದಂತೆಯೇ ಬಿಡಲಾಗಿದೆ. ಸಂಪೂರ್ಣವಾಗಿ ಬೆಳಗಾವಿ ಮತ್ತು ಕಲಬುರಗಿ ವಿಭಾಗಗಳೊಳಗಿರುವ ಕ್ಷೇತ್ರಗಳನ್ನು ಮಾತ್ರ ಮತ್ತೆ ಎಳೆಯಲಾಗಿದೆ. ನಕ್ಷೆಯ ಹೆಚ್ಚಿನ ಭಾಗ ಮುಟ್ಟದಂತೆ ಕಾಣುವಾಗಲೂ, ಕೆಲವೇ ಜಿಲ್ಲೆಗಳ ಬದಲಾವಣೆ ಎಷ್ಟು ದೂರ ಹೋಗಬಹುದು ಎಂಬುದನ್ನು ಇದು ತೋರಿಸುತ್ತದೆ.'],
      ['ndaC', 'ಗರಿಷ್ಠ', 'ಆಕಾರಕ್ಕೆ ಮಿತಿಯಿಲ್ಲ. ಕ್ಷೇತ್ರ ಒಂದೇ ತುಂಡಾಗಿರಬೇಕು ಮತ್ತು ಗಾತ್ರ ±10% ಒಳಗಿರಬೇಕು ಎಂಬುದಷ್ಟೇ ನಿಯಮ. ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳನ್ನು ಒಡೆಯದೆ ಈ ಮತಗಳಿಂದ NDAಗೆ ಸಿಗಬಹುದಾದ ಗರಿಷ್ಠ ಸ್ಥಾನ ಸುಮಾರು ಇಷ್ಟೇ.']
    ],
    inc: [
      ['incS', 'ಸೂಕ್ಷ್ಮ', 'ಗಡಿಗಳು ಬಹುತೇಕ ತಟಸ್ಥ ನಕ್ಷೆಯಷ್ಟೇ ಅಚ್ಚುಕಟ್ಟಾಗಿವೆ; ಗಡಿಯ ಉದ್ದ ಹೆಚ್ಚೆಂದರೆ 5% ಜಾಸ್ತಿ. ನಿಕಟ ಸ್ಪರ್ಧೆಯ ಕ್ಷೇತ್ರಗಳ ಅಂಚಿನಲ್ಲಿರುವ ಕೆಲವು ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳು ಮಾತ್ರ ಕೈ ಬದಲಿಸುತ್ತವೆ. ಇಷ್ಟು ಸಣ್ಣ ವಾಲಿಕೆಯನ್ನು ಗುರುತಿಸುವುದು ಅತ್ಯಂತ ಕಷ್ಟ.'],
      ['inc', 'ಸಮತೋಲಿತ', 'ಗಡಿಗಳು ತಟಸ್ಥ ನಕ್ಷೆಗಿಂತ 25% ವರೆಗೆ ಹೆಚ್ಚು ಅಂಕುಡೊಂಕಾಗಿರಬಹುದು. ಈ ಪುಟದ ಉಳಿದ ಭಾಗಗಳಲ್ಲಿ ಬಳಸಿರುವ INC ನಕ್ಷೆ ಇದೇ.'],
      ['incR', 'ದಕ್ಷಿಣ ಕೇಂದ್ರಿತ', 'ಉತ್ತರದ ವಿಭಾಗಗಳನ್ನು ಮುಟ್ಟುವ ಪ್ರತಿ ಕ್ಷೇತ್ರವನ್ನೂ ತಟಸ್ಥ ನಕ್ಷೆಯಲ್ಲಿದ್ದಂತೆಯೇ ಬಿಡಲಾಗಿದೆ. ಸಂಪೂರ್ಣವಾಗಿ ಬೆಂಗಳೂರು ಮತ್ತು ಮೈಸೂರು ವಿಭಾಗಗಳೊಳಗಿರುವ ಕ್ಷೇತ್ರಗಳನ್ನು ಮಾತ್ರ ಮತ್ತೆ ಎಳೆಯಲಾಗಿದೆ. ನಕ್ಷೆಯ ಹೆಚ್ಚಿನ ಭಾಗ ಮುಟ್ಟದಂತೆ ಕಾಣುವಾಗಲೂ, ಕೆಲವೇ ಜಿಲ್ಲೆಗಳ ಬದಲಾವಣೆ ಎಷ್ಟು ದೂರ ಹೋಗಬಹುದು ಎಂಬುದನ್ನು ಇದು ತೋರಿಸುತ್ತದೆ.'],
      ['incC', 'ಗರಿಷ್ಠ', 'ಆಕಾರಕ್ಕೆ ಮಿತಿಯಿಲ್ಲ. ಕ್ಷೇತ್ರ ಒಂದೇ ತುಂಡಾಗಿರಬೇಕು ಮತ್ತು ಗಾತ್ರ ±10% ಒಳಗಿರಬೇಕು ಎಂಬುದಷ್ಟೇ ನಿಯಮ. ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳನ್ನು ಒಡೆಯದೆ ಈ ಮತಗಳಿಂದ INCಗೆ ಸಿಗಬಹುದಾದ ಗರಿಷ್ಠ ಸ್ಥಾನ ಸುಮಾರು ಇಷ್ಟೇ.']
    ]
  };
  function stratSection(fav, fmt) {
    const P = party(fav), O = party(fav === 'nda' ? 'inc' : 'nda');
    const seats = an => fav === 'nda' ? an.nN : an.nI, oseats = an => fav === 'nda' ? an.nI : an.nN;
    const ne = analyse(plans[KEYS[fmt].neutral]);
    const ens = D.ensemble[fmt], eLo = Math.min(...ens), eHi = Math.max(...ens);
    const rows = STRATS[fav].map(([v, name, desc]) => {
      const key = KEYS[fmt][v]; if (!plans[key]) return null;
      const ti = analyse(plans[key]);
      return { v, key, name, desc, ti, moved: movedFrom(plans[KEYS[fmt].neutral], plans[key]), be: breakEven(ne, ti, fav), outside: ti.nN < eLo || ti.nN > eHi };
    }).filter(Boolean);
    const other = fav === 'nda' ? 'inc' : 'nda';
    document.getElementById(fav + 'Cards').innerHTML = rows.map(r => `
      <div class="card strat">
        <div class="exhead"><h3>${r.name}</h3><span class="num">${fmt} ಕ್ಷೇತ್ರಗಳು</span></div>
        <div class="score"><div><span class="n ${fav}">${seats(r.ti)}</span><span class="lbl">${P} ಸ್ಥಾನಗಳು (ತಟಸ್ಥ ನಕ್ಷೆ: ${seats(ne)})</span></div><div><span class="n ${other}">${oseats(r.ti)}</span><span class="lbl">${O} ಸ್ಥಾನಗಳು (ತಟಸ್ಥ ನಕ್ಷೆ: ${oseats(ne)})</span></div></div>
        <p>${r.desc}</p>
        <table class="tbl"><tbody>
          <tr><td>ತಟಸ್ಥ ನಕ್ಷೆಯಿಂದ ಸರಿಸಿದ ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳು</td><td class="num">224ರಲ್ಲಿ ${r.moved}</td></tr>
          <tr><td>ಕ್ಷೇತ್ರದ ಸರಾಸರಿ ಹರವು</td><td class="num">${r.ti.spreadKm.toFixed(0)} ಕಿ.ಮೀ. (ತಟಸ್ಥ ${ne.spreadKm.toFixed(0)})</td></tr>
          <tr><td>ದಕ್ಷತೆಯ ಅಂತರ</td><td class="num">${pct(Math.abs(r.ti.eg))} → ${r.ti.eg > 0 ? 'INC' : 'NDA'}</td></tr>
          <tr><td>5 ಅಂಶಕ್ಕಿಂತ ಕಡಿಮೆ ಅಂತರದ ${P} ಸ್ಥಾನಗಳು</td><td class="num">${r.ti.live.filter(s => s.win === fav && s.narrow).length}</td></tr>
          <tr><td>ಲಾಭವನ್ನು ಅಳಿಸುವ ${P} ವಿರುದ್ಧದ ಮತ ಪಲ್ಲಟ</td><td class="num">${r.be === null ? 'ಲಾಭವಿಲ್ಲ' : '≈' + r.be + ' ಅಂಶ'}</td></tr>
          <tr><td>ತಟಸ್ಥ ವ್ಯಾಪ್ತಿಯೊಳಗಿದೆಯೇ (NDA ${eLo}–${eHi})?</td><td class="num">${r.outside ? '<b style="color:var(--warn)">ಇಲ್ಲ</b>' : 'ಹೌದು'}</td></tr>
        </tbody></table>
        <button data-key="${r.key}" class="showB">ಮೇಲಿನ “ನಂತರ” ನಕ್ಷೆಯಲ್ಲಿ ತೋರಿಸಿ</button>
      </div>`).join('');
    document.querySelectorAll('#' + fav + 'Cards .showB').forEach(b => b.addEventListener('click', () => {
      setPlan(B, b.dataset.key); document.querySelector('.verdict').scrollIntoView({ behavior: 'auto' });
    }));
    const lo = rows[0], hi = rows[rows.length - 1], reg = rows.find(r => r.v === fav + 'R'), bal = rows.find(r => r.v === fav);
    const ceilNote = bal && seats(hi.ti) === seats(bal.ti)
      ? ` ಆಕಾರದ ಮಿತಿಯನ್ನು ತೆಗೆದರೂ ಸಮತೋಲಿತ ನಕ್ಷೆಗಿಂತ ಹೆಚ್ಚು ಸ್ಥಾನ ಸಿಗುವುದಿಲ್ಲ. ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳನ್ನು ಒಡೆಯದೆ, ±10% ಗಾತ್ರದ ನಿಯಮದೊಂದಿಗೆ, ಈ ಮತಗಳಿಂದ ${P}ಗೆ ಸಿಗಬಹುದಾದ ಗರಿಷ್ಠ ಸ್ಥಾನ ${fmt}ರಲ್ಲಿ ಸುಮಾರು ${seats(hi.ti)}.`
      : bal ? ` ಆಕಾರದ ಮಿತಿಯನ್ನು ತೆಗೆದರೆ ಸಮತೋಲಿತ ನಕ್ಷೆಗಿಂತ ${seats(hi.ti) - seats(bal.ti)} ಸ್ಥಾನ ಹೆಚ್ಚು ಸಿಗುತ್ತದೆ. ಈ ಮತಗಳಿಂದ ${P}ಗೆ ಸಿಗಬಹುದಾದ ಗರಿಷ್ಠ ಸ್ಥಾನ ಸುಮಾರು ಇಷ್ಟೇ.` : '';
    const subtleCeil = seats(lo.ti) === seats(hi.ti) && seats(lo.ti) > seats(ne)
      ? ` <b>ಸೂಕ್ಷ್ಮ ನಕ್ಷೆಯೇ ಆ ಗರಿಷ್ಠವನ್ನು ತಲುಪುತ್ತದೆ.</b> ತಟಸ್ಥ ನಕ್ಷೆಗಿಂತ ಕೇವಲ 5% ಹೆಚ್ಚು ಗಡಿ ಇರುವ ನಕ್ಷೆಯೇ ಇಡೀ ವಾಲಿಕೆಯನ್ನು ಹೊತ್ತಿದೆ. ಹಾಗಾಗಿ ನಕ್ಷೆ ಬಹುತೇಕ ತಟಸ್ಥವಾಗಿ ಕಾಣುವುದು ಅದು ತಟಸ್ಥ ಎಂಬುದಕ್ಕೆ ಪುರಾವೆಯಲ್ಲ.` : '';
    const quiet = rows.filter(r => !r.outside && seats(r.ti) > seats(ne));
    const regText = reg ? (fav === 'nda'
      ? `ಉತ್ತರ ಕೇಂದ್ರಿತ ನಕ್ಷೆಯು ದಕ್ಷಿಣಕ್ಕೆ ಚಾಚುವ ಯಾವ ಕ್ಷೇತ್ರವನ್ನೂ ಮುಟ್ಟದೆ ${seats(reg.ti)} ಸ್ಥಾನಗಳನ್ನು ತಲುಪುತ್ತದೆ. ದಕ್ಷಿಣ ಕರ್ನಾಟಕವನ್ನು ಮಾತ್ರ ನೋಡುವ ಪರಿಶೀಲಕರಿಗೆ ಅಸಹಜವಾದದ್ದೇನೂ ಕಾಣುವುದಿಲ್ಲ.`
      : `ದಕ್ಷಿಣ ಕೇಂದ್ರಿತ ನಕ್ಷೆಯು ಉತ್ತರಕ್ಕೆ ಚಾಚುವ ಯಾವ ಕ್ಷೇತ್ರವನ್ನೂ ಮುಟ್ಟದೆ ${seats(reg.ti)} ಸ್ಥಾನಗಳನ್ನು ತಲುಪುತ್ತದೆ. ಉತ್ತರ ಕರ್ನಾಟಕವನ್ನು ಮಾತ್ರ ನೋಡುವ ಪರಿಶೀಲಕರಿಗೆ ಅಸಹಜವಾದದ್ದೇನೂ ಕಾಣುವುದಿಲ್ಲ.`) : '';
    const bes = rows.map(r => r.be).filter(x => x !== null);
    const intro = fav === 'nda'
      ? `<p>ಈ ಮತಗಳಲ್ಲಿ NDA ಆರಂಭದಲ್ಲೇ ಮುಂದಿದೆ: ಎರಡು ಪಕ್ಷಗಳ ಮತಗಳಲ್ಲಿ ${pct(NDA_SHARE)} ಪಾಲಿನೊಂದಿಗೆ, ${fmt} ಕ್ಷೇತ್ರಗಳ ತಟಸ್ಥ ನಕ್ಷೆಯೇ ಅದಕ್ಕೆ ${ne.nN} ಸ್ಥಾನಗಳನ್ನು ಕೊಡುತ್ತದೆ. NDAಯ ಪ್ರತಿ ತಂತ್ರವೂ ಒಂದೇ ಕೆಲಸ ಮಾಡುತ್ತದೆ: ಕಲಬುರಗಿ ವಿಭಾಗ ಮತ್ತು ಬೆಂಗಳೂರಿನಲ್ಲಿ ಒಟ್ಟಾಗಿರುವ INC ಮತಗಳನ್ನು ನೆರೆಯ ಕ್ಷೇತ್ರಗಳಿಗೆ ಹಂಚುತ್ತದೆ. ಆಗ INC ಹೆಚ್ಚು ಕಡೆಗಳಲ್ಲಿ ಕೆಲವೇ ಅಂಶಗಳಿಂದ ಸೋಲುತ್ತದೆ.</p>`
      : `<p>ಈ ಮತಗಳಲ್ಲಿ INCಯ ಸಮಸ್ಯೆ ಸಂಖ್ಯೆಯಲ್ಲ, ಭೂಗೋಳ. ಅದರ 2024ರ ಮತಗಳು ಕಲಬುರಗಿ ವಿಭಾಗ ಮತ್ತು ಮಧ್ಯ ಬೆಂಗಳೂರಿನಲ್ಲಿ ಒತ್ತೊತ್ತಾಗಿವೆ. ಹಾಗಾಗಿ ${fmt} ಕ್ಷೇತ್ರಗಳ ತಟಸ್ಥ ನಕ್ಷೆಯು ${pct(1 - NDA_SHARE)} ಮತಗಳಿಗೆ ${ne.nI} ಸ್ಥಾನಗಳನ್ನು ಕೊಡುತ್ತದೆ. INCಯ ಪ್ರತಿ ತಂತ್ರವೂ ಒಂದೇ ಕೆಲಸ ಮಾಡುತ್ತದೆ: ಆ ಹೆಚ್ಚುವರಿ ಮತಗಳನ್ನು ತೆಗೆದು, NDA ಕೆಲವೇ ಅಂಶಗಳಿಂದ ಮುಂದಿರುವ ಹತ್ತಿರದ ಕ್ಷೇತ್ರಗಳಿಗೆ ಹರಡುತ್ತದೆ.</p>`;
    const durable = fav === 'nda'
      ? `<p>${bes.length ? `NDA ಕಡೆಗಿನ ವಾಲಿಕೆ ಎಷ್ಟು ಬಾಳಿಕೆ ಬರುತ್ತದೆ? ರಾಜ್ಯದಾದ್ಯಂತ NDA ವಿರುದ್ಧ ಸುಮಾರು ${Math.min(...bes)}${Math.max(...bes) !== Math.min(...bes) ? '–' + Math.max(...bes) : ''} ಅಂಶಗಳ ಮತ ಪಲ್ಲಟವಾದರೆ ಈ ನಕ್ಷೆಗಳ ಹೆಚ್ಚುವರಿ ಸ್ಥಾನಗಳು ಅಳಿಸಿಹೋಗುತ್ತವೆ.` : ''} ನಿಜವಾದ ಮರುರಚನೆಯು ಎಸ್‌ಸಿ/ಎಸ್‌ಟಿ ಮೀಸಲು ಕ್ಷೇತ್ರಗಳನ್ನೂ ಪಾಲಿಸಬೇಕು; ಈ ಮಾದರಿ ಅದನ್ನು ಪರಿಗಣಿಸಿಲ್ಲ.</p>`
      : `<p>INCಯ ಪ್ರತಿ ನಕ್ಷೆಯೂ ದುರ್ಬಲ. ಅದರ ಹೆಚ್ಚುವರಿ ಸ್ಥಾನಗಳು ಅಲ್ಪ ಅಂತರದ ಗೆಲುವುಗಳು. INC ವಿರುದ್ಧ ಕೆಲವೇ ಅಂಶಗಳ ಮತ ಪಲ್ಲಟವಾದರೆ ಲಾಭ ಹೋಗುತ್ತದೆ; ಇನ್ನೂ ದೊಡ್ಡ ಪಲ್ಲಟವಾದರೆ ಆ ಹೆಚ್ಚುವರಿ ಸ್ಥಾನಗಳು NDA ಪಾಲಾಗುತ್ತವೆ. ನಿಜವಾದ ಮರುರಚನೆಯು ಎಸ್‌ಸಿ/ಎಸ್‌ಟಿ ಮೀಸಲು ಕ್ಷೇತ್ರಗಳನ್ನೂ ಪಾಲಿಸಬೇಕು; ಈ ಮಾದರಿ ಅದನ್ನು ಪರಿಗಣಿಸಿಲ್ಲ.</p>`;
    document.getElementById(fav + 'Summary').innerHTML = intro + `
      <p>ಹೆಚ್ಚು ಸ್ಥಾನ ಬೇಕೆಂದರೆ ಬದಲಾವಣೆ ಹೆಚ್ಚು ಎದ್ದು ಕಾಣುತ್ತದೆ. ಸೂಕ್ಷ್ಮ ನಕ್ಷೆಯು ${lo.moved} ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳನ್ನು ಸರಿಸಿ ${P}ಗೆ ${seats(lo.ti)} ಸ್ಥಾನ ಕೊಡುತ್ತದೆ. ಗರಿಷ್ಠ ನಕ್ಷೆಯು ${seats(hi.ti)} ಸ್ಥಾನ ತಲುಪುತ್ತದೆ, ಆದರೆ ${hi.moved} ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳನ್ನು ಸರಿಸುತ್ತದೆ ಮತ್ತು ಕ್ಷೇತ್ರದ ಸರಾಸರಿ ಹರವನ್ನು ${hi.ti.spreadKm.toFixed(0)} ಕಿ.ಮೀ.ಗೆ ಒಯ್ಯುತ್ತದೆ; ತಟಸ್ಥ ನಕ್ಷೆಯಲ್ಲಿ ಅದು ${ne.spreadKm.toFixed(0)} ಕಿ.ಮೀ.${ceilNote}${subtleCeil} ${regText}</p>
      ${quiet.length ? `<p><b>ಸದ್ದಿಲ್ಲದ ವಾಲಿಕೆಗಳು ಅಸಹಜತೆಯ ಪರೀಕ್ಷೆಯಲ್ಲಿ ಪಾಸಾಗುತ್ತವೆ.</b> ತಟಸ್ಥ ನಕ್ಷೆಗಳ ವ್ಯಾಪ್ತಿಯೊಳಗೇ ಬರುವವು: ${listNames(quiet.map(r => `${r.name} ನಕ್ಷೆ (${P} +${seats(r.ti) - seats(ne)})`))}. ಹಾಗಾಗಿ ಸ್ಥಾನಗಳ ಸಂಖ್ಯೆಯನ್ನು ತಟಸ್ಥ ನಕ್ಷೆಗಳೊಂದಿಗೆ ಹೋಲಿಸಿದರೆ ಇದು ಪತ್ತೆಯಾಗುವುದಿಲ್ಲ. ಸಣ್ಣ ವಾಲಿಕೆಯನ್ನು ಹಿಡಿಯಲು ಕರಡನ್ನು ತಟಸ್ಥ ಪರ್ಯಾಯಗಳೊಂದಿಗೆ ಕ್ಷೇತ್ರವಾರು ಹೋಲಿಸಬೇಕು. ಅದಕ್ಕೇ ದತ್ತಾಂಶದ ಪ್ರಕಟಣೆ ಮತ್ತು ಸಾರ್ವಜನಿಕ ಆಕ್ಷೇಪಣೆಗಳು ಮುಖ್ಯ.</p>` : ''}
      ` + durable;
  }
  const incSection = fmt => stratSection('inc', fmt);

  // ---------- comparison grid ----------
  function compareSection(fmt) {
    const keys = fmt === 28 ? ['current', 'neutral28', 'ndaS28', 'nda28', 'ndaR28', 'ndaC28', 'incS28', 'inc28', 'incR28', 'incC28'] : ['neutral', 'ndaS', 'nda', 'ndaR', 'ndaC', 'incS', 'inc', 'incR', 'incC'];
    const neKey = KEYS[fmt].neutral, ne = analyse(plans[neKey]);
    const ens = D.ensemble[fmt], eLo = Math.min(...ens), eHi = Math.max(...ens);
    const varOf = k => Object.keys(KEYS[fmt]).find(v => KEYS[fmt][v] === k);
    const grid = document.getElementById('cmpGrid'); grid.innerHTML = '';
    const tableRows = [];
    keys.filter(k => plans[k]).forEach(k => {
      const an = analyse(plans[k]);
      const card = document.createElement('button'); card.className = 'mini'; card.type = 'button';
      card.setAttribute('aria-label', `${PLAN_LABELS[k]}: “ನಂತರ” ನಕ್ಷೆಯಲ್ಲಿ ತೋರಿಸಿ`);
      const svg = el('svg', { viewBox: `0 0 ${D.W} ${D.H}`, role: 'img' });
      ACS.forEach((a, i) => { const s = an.seats[plans[k][i]]; el('path', { d: a.d, class: 'acm', style: `fill:var(--${s.win}-${s.tone + 1})` }, svg); });
      const title = document.createElement('span'); title.className = 'mt'; title.textContent = cap(PLAN_LABELS[k].replace(/^\d+ ಕ್ಷೇತ್ರಗಳು · /, ''));
      const sc = document.createElement('span'); sc.className = 'ms';
      sc.innerHTML = `<b style="color:var(--nda)">${an.nN}</b> – <b style="color:var(--inc)">${an.nI}</b>`;
      card.append(title, svg, sc);
      card.addEventListener('click', () => { setPlan(B, k); document.querySelector('.verdict').scrollIntoView({ behavior: 'auto' }); });
      grid.appendChild(card);
      const v = varOf(k), fav = v && VAR[v] ? VAR[v].fav : null;
      const be = fav ? breakEven(ne, an, fav) : null;
      tableRows.push({ k, an, moved: k === neKey ? 0 : movedFrom(plans[neKey], plans[k]), be, fav, inside: an.nN >= eLo && an.nN <= eHi });
    });
    document.getElementById('cmpTable').innerHTML = `
      <thead><tr><th>ನಕ್ಷೆ</th><th class="num">NDA</th><th class="num">INC</th><th class="num">ದಕ್ಷತೆಯ ಅಂತರ</th><th class="num">ತುಂಬಿಸಿದವು (NDA/INC)</th><th class="num">&lt;5 ಅಂಶ ಅಂತರ</th><th class="num">ತಟಸ್ಥದಿಂದ ಸರಿಸಿದ್ದು</th><th class="num">ಕ್ಷೇತ್ರದ ಹರವು</th><th class="num">ವಾಲಿಕೆ ಅಳಿಸುವ ಪಲ್ಲಟ</th><th class="num">ತಟಸ್ಥ ವ್ಯಾಪ್ತಿ?</th></tr></thead>
      <tbody>${tableRows.map(r => `<tr>
        <td>${cap(PLAN_LABELS[r.k].replace(/^\d+ ಕ್ಷೇತ್ರಗಳು · /, ''))}</td>
        <td class="num">${r.an.nN}</td><td class="num">${r.an.nI}</td>
        <td class="num"${Math.abs(r.an.eg) > 0.07 ? ' style="color:var(--warn)"' : ''}>${pct(Math.abs(r.an.eg))} → ${r.an.eg > 0 ? 'INC' : 'NDA'}</td>
        <td class="num">${r.an.packedN}/${r.an.packedI}</td><td class="num">${r.an.narrow}</td>
        <td class="num">${r.k === 'current' ? '—' : r.moved}</td><td class="num">${r.an.spreadKm.toFixed(0)} ಕಿ.ಮೀ.</td>
        <td class="num">${r.fav ? (r.be === null ? 'ಲಾಭವಿಲ್ಲ' : party(r.fav) + ' ವಿರುದ್ಧ ≈' + r.be + ' ಅಂಶ') : '—'}</td>
        <td class="num">${r.inside ? 'ಒಳಗೆ' : '<b style="color:var(--warn)">ಹೊರಗೆ</b>'}</td></tr>`).join('')}</tbody>`;
    document.getElementById('cmpNote').textContent = `${fmt} ಕ್ಷೇತ್ರಗಳ ತಟಸ್ಥ ನಕ್ಷೆಗಳು NDAಗೆ ${eLo}–${eHi} ಸ್ಥಾನ ಕೊಡುತ್ತವೆ. ಪ್ರತಿ ನಕ್ಷೆಯೂ ಎರಡು ಪಕ್ಷಗಳ ಅದೇ ${fmtIN(TOT)} ಮತಗಳನ್ನು ಬಳಸುತ್ತದೆ. ಒಂದು ನಕ್ಷೆಯ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿದರೆ ಅದು ಮೇಲಿನ “ನಂತರ” ನಕ್ಷೆಯಲ್ಲಿ ತೆರೆಯುತ್ತದೆ.`;
  }
  function drawHist(fmt) {
    const ens = D.ensemble[fmt]; if (!ens || !ens.length) return;
    const KK = KEYS[fmt];
    document.querySelectorAll('#histFmt button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === String(fmt)));
    const counts = {}; ens.forEach(v => counts[v] = (counts[v] || 0) + 1);
    const marks = { neutral: analyse(plans[KK.neutral]).nN, nda: analyse(plans[KK.nda]).nN, inc: analyse(plans[KK.inc]).nN };
    if (fmt === 28) marks.actual = analyse(plans.current).nN;
    const lo = Math.min(...ens, ...Object.values(marks)) - 1, hi = Math.max(...ens, ...Object.values(marks)) + 1;
    const W = 560, H = 250, L = 34, R = 12, T = 44, B2 = 36;
    const xs = v => L + (v - lo + .5) / (hi - lo + 1) * (W - L - R);
    const bw = (W - L - R) / (hi - lo + 1) * .8;
    const maxC = Math.max(...Object.values(counts));
    const ys = c => T + (1 - c / maxC) * (H - T - B2);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="ತಟಸ್ಥ ನಕ್ಷೆಗಳಲ್ಲಿ NDA ಸ್ಥಾನಗಳ ಹಂಚಿಕೆ">`;
    for (let g = 0; g <= 4; g++) { const c = maxC * g / 4, y = ys(c); s += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" style="stroke:var(--rule)"/><text x="${L - 6}" y="${y + 4}" text-anchor="end">${Math.round(100 * c / ens.length)}%</text>`; }
    for (let v = lo; v <= hi; v++) {
      const c = counts[v] || 0;
      if (c) s += `<rect x="${xs(v) - bw / 2}" y="${ys(c)}" width="${bw}" height="${H - B2 - ys(c)}" rx="1.5" style="fill:var(--muted);opacity:.55"/>`;
      s += `<text x="${xs(v)}" y="${H - B2 + 16}" text-anchor="middle">${v}</text>`;
    }
    s += `<text x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">${fmt}ರಲ್ಲಿ NDA ಸ್ಥಾನಗಳು (2024ರ ಅದೇ ಮತಗಳು)</text>`;
    const mk = [['inc', 'INCಗಾಗಿ ಎಳೆದದ್ದು', 'var(--inc)'], ['neutral', 'ತಟಸ್ಥ', 'var(--ink)'], ['nda', 'NDAಗಾಗಿ ಎಳೆದದ್ದು', 'var(--nda)']];
    if (fmt === 28) mk.splice(1, 0, ['actual', '2024ರ ನಿಜವಾದ ನಕ್ಷೆ', 'var(--accent)']);
    const placed = [];
    mk.forEach(([k, lab, col]) => {
      const x = xs(marks[k]); let row = 0; while (placed.some(p => p.row === row && Math.abs(p.x - x) < 135)) row++; placed.push({ x, row });
      const ty = 14 + row * 14;
      s += `<g class="mk"><line x1="${x}" x2="${x}" y1="${ty + 4}" y2="${H - B2}" style="stroke:${col};stroke-width:2"/><text x="${x}" y="${ty}" text-anchor="middle" style="fill:${col}">${lab}: ${marks[k]}</text></g>`;
    });
    s += '</svg>';
    document.getElementById('hist').innerHTML = s;
    document.getElementById('ensN').textContent = ens.length;
    const geN = ens.filter(v => v >= marks.nda).length, leI = ens.filter(v => v <= marks.inc).length;
    const sorted = [...ens].sort((a, b) => a - b);
    document.getElementById('ensNote').textContent =
      `90% ತಟಸ್ಥ ನಕ್ಷೆಗಳು NDAಗೆ ${sorted[Math.floor(.05 * ens.length)]}ರಿಂದ ${sorted[Math.floor(.95 * ens.length)]} ಸ್ಥಾನಗಳನ್ನು ಕೊಡುತ್ತವೆ. ` +
      `NDAಗಾಗಿ ಎಳೆದ ನಕ್ಷೆಯ ${marks.nda} ಸ್ಥಾನಗಳನ್ನು ಮುಟ್ಟುವ ತಟಸ್ಥ ನಕ್ಷೆಗಳು: ${ens.length}ರಲ್ಲಿ ${geN}. INCಗಾಗಿ ಎಳೆದ ನಕ್ಷೆಯಂತೆ NDAಯನ್ನು ${marks.inc} ಸ್ಥಾನಗಳಿಗೆ ಇಳಿಸುವವು: ${leI}.` +
      (fmt === 28 ? ` 2024ರ ನಿಜವಾದ ನಕ್ಷೆಯು NDAಗೆ ${marks.actual} ಸ್ಥಾನ ಕೊಟ್ಟಿತು. ಇದು ತಟಸ್ಥ ವ್ಯಾಪ್ತಿಯೊಳಗಿದೆ.` : '');
  }

  // ---------- written analysis for both sides ----------
  function listNames(arr) { return arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + ' ಮತ್ತು ' + arr[arr.length - 1]; }
  function writeup(fmt) {
    document.getElementById('wFmt').textContent = fmt;
    const ne = analyse(plans[KEYS[fmt].neutral]);
    const nePlan = plans[KEYS[fmt].neutral];
    ['nda', 'inc'].forEach(fav => {
      const opp = fav === 'nda' ? 'inc' : 'nda', F = party(fav), O = party(opp);
      const tPlan = plans[KEYS[fmt][fav]], ti = analyse(tPlan);
      const sN = stats(ne, fav), sT = stats(ti, fav);
      const favShare = fav === 'nda' ? NDA_SHARE : 1 - NDA_SHARE;

      // regions gained
      const reg = {};
      [['n', ne], ['t', ti]].forEach(([tag, an]) => an.live.forEach(s => {
        const d = divOf(s); reg[d] = reg[d] || { n: 0, t: 0 }; if (s.win === fav) reg[d][tag]++;
      }));
      const gains = Object.entries(reg).map(([d, r]) => [d, r.t - r.n]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
      const gainTxt = gains.length ? listNames(gains.map(([d, g]) => `${d} (+${g})`)) : 'ಹಲವು ಪ್ರದೇಶಗಳು';

      // newly cracked opp-leading ACs
      const inFavSeat = (an, plan, i) => an.seats[plan[i]].win === fav;
      const newly = ACS.map((a, i) => i).filter(i => acLead(i).p === opp && inFavSeat(ti, tPlan, i) && !inFavSeat(ne, nePlan, i))
        .sort((a, b) => acLead(b).by - acLead(a).by);
      const crackEx = newly.slice(0, 4).map(i => `${ACS[i].name} (${O} +${(acLead(i).by / 1000).toFixed(0)} ಸಾವಿರ)`);

      // packed opp seats
      const oppSeats = ti.live.filter(s => s.win === opp).sort((a, b) => b.winShare - a.winShare);
      const oppSeatTxt = oppSeats.slice(0, 4).map(s => `ಕ್ಷೇತ್ರ ${s.no} (${s.name}, ${pct(s.winShare, 0)})`);
      const packedSeats = oppSeats.filter(s => s.winShare >= 0.6);
      const oppCore = oppSeats.length ? [...oppSeats[0].acs].sort((a, b) => (ACS[b][opp] - ACS[b][fav]) - (ACS[a][opp] - ACS[a][fav])).slice(0, 3).map(i => ACS[i].name) : [];

      // swing break-even
      const seatsAt = (an, sw) => an.live.filter(s => ((fav === 'nda' ? s.share : 1 - s.share) + sw / 100) > 0.5).length;
      let be = null; for (let sw = 0; sw >= -15; sw -= 0.5) { if (seatsAt(ti, sw) <= seatsAt(ne, sw)) { be = Math.abs(sw); break; } }

      const start = fav === 'nda'
        ? `ಎರಡು ಪಕ್ಷಗಳ ಮತಗಳಲ್ಲಿ NDA ಪಾಲು ${pct(favShare)}; ಅದು ರಾಜ್ಯದಾದ್ಯಂತ ಸಾಕಷ್ಟು ಸಮನಾಗಿ ಹರಡಿದೆ. ಇದೇ ಅದಕ್ಕೆ ಸಹಾಯ ಮಾಡುತ್ತದೆ. ${fmt} ಕ್ಷೇತ್ರಗಳ ತಟಸ್ಥ ನಕ್ಷೆಯು ಅದಕ್ಕೆ ${sN.favSeats} ಸ್ಥಾನ ಕೊಡುತ್ತದೆ (${pct(sN.favSeats / fmt, 0)}), ಅಂದರೆ ಮತಪಾಲಿಗಿಂತ ಹೆಚ್ಚು.`
        : `ಎರಡು ಪಕ್ಷಗಳ ಮತಗಳಲ್ಲಿ INC ಪಾಲು ${pct(favShare)}; ಆದರೆ ಅದರ ಬಹುಪಾಲು ಕಲಬುರಗಿ ವಿಭಾಗ ಮತ್ತು ಮಧ್ಯ ಬೆಂಗಳೂರಿನ ಕೆಲವು ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ಕೇಂದ್ರೀಕೃತವಾಗಿದೆ. ${fmt} ಕ್ಷೇತ್ರಗಳ ತಟಸ್ಥ ನಕ್ಷೆಯು ಅದಕ್ಕೆ ${sN.favSeats} ಸ್ಥಾನ ಮಾತ್ರ ಕೊಡುತ್ತದೆ (${pct(sN.favSeats / fmt, 0)}), ಏಕೆಂದರೆ ಅದರ ಹಲವು ಮತಗಳು ಅದು ಈಗಾಗಲೇ ಗೆಲ್ಲುವ ಕ್ಷೇತ್ರಗಳಲ್ಲೇ ರಾಶಿಯಾಗುತ್ತವೆ.`;

      const html = `
        <h3>${F} ಕಡೆಗೆ ವಾಲಿಸುವುದು</h3>
        <div class="resline">${F}: ${sN.favSeats} → <b>${sT.favSeats}</b> (ಒಟ್ಟು ${fmt} ಕ್ಷೇತ್ರಗಳು) · ${O}: ${sN.oppSeats} → <b>${sT.oppSeats}</b></div>
        <h4>ಆರಂಭದ ಸ್ಥಿತಿ</h4>
        <p>${start}</p>
        <h4>1. ಎಲ್ಲಿ ಹೋರಾಡಬೇಕು ಎಂದು ಆರಿಸುವುದು</h4>
        <p>ಹೆಚ್ಚಿನ ಲಾಭ ಬರುವುದು ಇಲ್ಲಿಂದ: ${gainTxt}. ಈ ಪ್ರದೇಶಗಳಲ್ಲಿ ಎರಡು ಪಕ್ಷಗಳ ಬಲ ಹತ್ತಿರ ಹತ್ತಿರ ಇದೆ. ಹಾಗಾಗಿ ಯಾವ ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳನ್ನು ಒಟ್ಟು ಸೇರಿಸಲಾಗಿದೆ ಎಂಬ ಸಣ್ಣ ಬದಲಾವಣೆಯೇ ಫಲಿತಾಂಶವನ್ನು ನಿರ್ಧರಿಸುತ್ತದೆ. ಒಂದೇ ಪಕ್ಷ ಪ್ರಬಲವಾಗಿರುವ ಪ್ರದೇಶಗಳನ್ನು ಬಹುತೇಕ ಹಾಗೆಯೇ ಬಿಡಲಾಗಿದೆ, ಏಕೆಂದರೆ ಅಲ್ಲಿ ಯಾವ ಗಡಿಯೂ ಫಲಿತಾಂಶವನ್ನು ಬದಲಿಸುವುದಿಲ್ಲ.</p>
        <h4>2. ${O} ಬಲವಿರುವ ಪ್ರದೇಶಗಳನ್ನು ಚದುರಿಸುವುದು</h4>
        <p>2024ರಲ್ಲಿ 224 ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ${sT.oppLeadACs} ಕಡೆ ${O} ಮುನ್ನಡೆ ಪಡೆದಿತ್ತು. ತಟಸ್ಥ ನಕ್ಷೆಯಲ್ಲೇ ಅವುಗಳಲ್ಲಿ ${sN.submerged}, ${F} ಗೆಲ್ಲುವ ಕ್ಷೇತ್ರಗಳೊಳಗಿವೆ. ವಾಲಿಸಿದ ನಕ್ಷೆಯು ಅದನ್ನು ${sT.submerged}ಕ್ಕೆ ಏರಿಸುತ್ತದೆ.
        ${crackEx.length ? `ಹೊಸದಾಗಿ ಚದುರಿಸಿದ ಕೆಲವು ಕ್ಷೇತ್ರಗಳು: ${listNames(crackEx)}. ಇವು ಈಗಲೂ ${O}ಗೇ ಹೆಚ್ಚು ಮತ ಹಾಕುತ್ತವೆ, ಆದರೆ ಪ್ರತಿಯೊಂದನ್ನೂ ${F} ಪರವಾದ ದೊಡ್ಡ ಪ್ರದೇಶಕ್ಕೆ ಸೇರಿಸಲಾಗಿದೆ. ಹಾಗಾಗಿ ಕ್ಷೇತ್ರ ${F} ಪಾಲಾಗುತ್ತದೆ.` : ''}
        ಒಟ್ಟಾರೆ, ${lakh(sT.submergedVotes)} ${O} ಮತಗಳು ${O} ಗೆಲ್ಲಲಾಗದ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ಸೇರುತ್ತವೆ.</p>
        <h4>3. ಚದುರಿಸಲಾಗದ್ದನ್ನು ತುಂಬಿಸುವುದು</h4>
        <p>${O} ಅತ್ಯಂತ ಪ್ರಬಲವಾಗಿರುವ ಪ್ರದೇಶಗಳು ಗಾತ್ರದ ನಿಯಮ ಮುರಿಯದೆ ವಿಭಜಿಸಲಾಗದಷ್ಟು ದೊಡ್ಡವು.
        ${packedSeats.length
          ? `ಅವುಗಳನ್ನು ${O} 60% ಅಥವಾ ಹೆಚ್ಚು ಮತಗಳೊಂದಿಗೆ ಗೆಲ್ಲುವ ${packedSeats.length} ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ಒಟ್ಟುಗೂಡಿಸಲಾಗಿದೆ${packedSeats.length > 4 ? '. ಅವುಗಳಲ್ಲಿ ಕೆಲವು:' : ':'} ${listNames(packedSeats.slice(0, 4).map(s => `ಕ್ಷೇತ್ರ ${s.no} (${s.name}, ${pct(s.winShare, 0)})`))}.`
          : `ಅವುಗಳನ್ನು ${O} ಈಗಲೂ ಗೆಲ್ಲುವ ${sT.oppSeats} ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ಗುಂಪು ಮಾಡಲಾಗಿದೆ${oppSeatTxt.length ? `. ಉದಾಹರಣೆಗೆ: ${listNames(oppSeatTxt)}` : ''}.`}
        ${oppCore.length ? `ಇವುಗಳಲ್ಲಿ ಅತ್ಯಂತ ಪ್ರಬಲವಾದ ಕ್ಷೇತ್ರದ ತಿರುಳು: ${listNames(oppCore)}.` : ''}
        ${O} ತನ್ನ ಕ್ಷೇತ್ರಗಳನ್ನು ಸರಾಸರಿ ${pct(sT.oppAvg)} ಮತಗಳೊಂದಿಗೆ ಗೆಲ್ಲುತ್ತದೆ; ತಟಸ್ಥ ನಕ್ಷೆಯಲ್ಲಿ ಅದು ${pct(sN.oppAvg)}. ಅಲ್ಲಿನ ಪ್ರತಿ ಹೆಚ್ಚುವರಿ ಮತವೂ ${O} ಬೇರೆಡೆ ಬಳಸಲಾಗದ ಮತ.</p>
        <h4>4. ${F} ಮತಗಳನ್ನು ಜಾಣತನದಿಂದ ಬಳಸುವುದು</h4>
        <p>${F} ಕ್ಷೇತ್ರಗಳನ್ನು ಸರಾಸರಿ ಸುಮಾರು ${pct(sT.favAvg, 0)} ಮತಗಳೊಂದಿಗೆ ಗೆಲ್ಲುವಂತೆ ಎಳೆಯಲಾಗಿದೆ. ಅದರ ${sT.favSeats} ಗೆಲುವುಗಳಲ್ಲಿ ${sT.cracked}, 58%ಕ್ಕಿಂತ ಕಡಿಮೆ ಮತಗಳೊಂದಿಗೆ ಬರುತ್ತವೆ. ಇದರಿಂದ ಅದರ ಮತಗಳು ದಕ್ಷವಾಗಿ ಬಳಕೆಯಾಗುತ್ತವೆ. ${F}ಯ ವ್ಯರ್ಥ ಮತಗಳು ${lakh(sT.wasted[fav])}; ತಟಸ್ಥ ನಕ್ಷೆಯಲ್ಲಿ ಅದು ${lakh(sN.wasted[fav])}. ${O}ಯ ವ್ಯರ್ಥ ಮತಗಳು ${lakh(sN.wasted[opp])}ದಿಂದ ${lakh(sT.wasted[opp])}ಕ್ಕೆ ಏರುತ್ತವೆ.</p>
        <h4>5. ನಿಯಮಗಳೊಳಗೇ ಇರುವುದು</h4>
        <p>ಪ್ರತಿ ಕ್ಷೇತ್ರವೂ ಒಂದೇ ತುಂಡಾಗಿದೆ ಮತ್ತು ಸರಾಸರಿ ಗಾತ್ರದ ±10% ಒಳಗಿದೆ. ಗಡಿಗಳು ತಟಸ್ಥ ನಕ್ಷೆಯಷ್ಟೇ ಅಡಕವಾಗಿವೆ. ಔಪಚಾರಿಕ ಪರಿಶೀಲನೆಯಲ್ಲಿ ಈ ನಕ್ಷೆ ಪಾಸಾಗುತ್ತದೆ.</p>
        <h4>ಫಲಿತಾಂಶ ಮತ್ತು ಅಪಾಯ</h4>
        <p>ಮತಗಳು ಬದಲಾಗದೆಯೇ ${F}ಗೆ ${sT.favSeats - sN.favSeats} ಸ್ಥಾನಗಳ ಲಾಭ. ದಕ್ಷತೆಯ ಅಂತರವು ${ne.eg > 0 ? 'INC' : 'NDA'} ಕಡೆಗೆ ${pct(Math.abs(ne.eg))} ಇದ್ದದ್ದು ${ti.eg > 0 ? 'INC' : 'NDA'} ಕಡೆಗೆ ${pct(Math.abs(ti.eg))} ಆಗುತ್ತದೆ.
        ${be !== null ? `${F} ವಿರುದ್ಧ ಸುಮಾರು ${be} ಅಂಶಗಳ ಮತ ಪಲ್ಲಟವಾಗುವವರೆಗೆ ಈ ಲಾಭ ಉಳಿಯುತ್ತದೆ. ಅದನ್ನು ಮೀರಿದರೆ, ಅಲ್ಪ ಅಂತರದ ಹಲವು ಕ್ಷೇತ್ರಗಳು ಒಟ್ಟಿಗೇ ಕೈತಪ್ಪುತ್ತವೆ.` : ''}</p>
        <h4>ಇದನ್ನು ಬಯಲು ಮಾಡುವ ಸುಳಿವುಗಳು</h4>
        <ul>
          ${crackEx.length ? `<li>${O} ಪರವಾದ ಪ್ರದೇಶಗಳನ್ನು (ಉದಾ. ${listNames(newly.slice(0, 2).map(i => ACS[i].name))}) ಅವುಗಳೊಂದಿಗೆ ಹೆಚ್ಚು ಸಾಮ್ಯವಿಲ್ಲದ ${F} ಪರವಾದ ಪ್ರದೇಶಗಳಿಗೆ ಸೇರಿಸಿರುವುದು.</li>` : ''}
          <li>52–57% ಮತಗಳೊಂದಿಗೆ ಗೆದ್ದ ${F} ಕ್ಷೇತ್ರಗಳ ಉದ್ದನೆಯ ಸಾಲು.</li>
          <li>ಅಸಾಮಾನ್ಯವಾಗಿ ದೊಡ್ಡ ಅಂತರದಿಂದ ಗೆದ್ದ ${O} ಕ್ಷೇತ್ರಗಳು.</li>
          ${Math.abs(ti.eg) >= 0.07
            ? `<li>7% ಎಚ್ಚರಿಕೆಯ ಗೆರೆಗಿಂತ ಬಹಳ ಮೇಲಿರುವ ${pct(Math.abs(ti.eg))} ದಕ್ಷತೆಯ ಅಂತರ, ಮತ್ತು ಅಸಹಜತೆಯ ಪರೀಕ್ಷೆಯಲ್ಲಿ ಪ್ರತಿ ತಟಸ್ಥ ನಕ್ಷೆಯ ವ್ಯಾಪ್ತಿಯಿಂದಲೂ ಹೊರಗಿರುವ ಸ್ಥಾನಗಳ ಸಂಖ್ಯೆ.</li>`
            : `<li>ದಕ್ಷತೆಯ ಅಂತರ ಒಂದರಿಂದಲೇ ಇದು ಸಿಕ್ಕಿಬೀಳುವುದಿಲ್ಲ: ${pct(Math.abs(ti.eg))} ನ್ಯಾಯಯುತವಾಗಿಯೇ ಕಾಣುತ್ತದೆ, ಏಕೆಂದರೆ ಈ ವಾಲಿಕೆಯು ಮುಖ್ಯವಾಗಿ ಕರ್ನಾಟಕದ ಸಹಜ ಒಲವನ್ನು ರದ್ದು ಮಾಡುತ್ತದೆ. ಅಸಹಜತೆಯ ಪರೀಕ್ಷೆ ಮಾತ್ರ ಇದನ್ನು ತೋರಿಸುತ್ತದೆ. ಯಾವ ತಟಸ್ಥ ನಕ್ಷೆಯೂ ${F}ಗೆ ${sT.favSeats} ಸ್ಥಾನ ಕೊಡುವುದಿಲ್ಲ.</li>`}
        </ul>`;
      document.getElementById(fav === 'nda' ? 'wNDA' : 'wINC').innerHTML = html;
    });
  }

  // ---------- anatomy of a tilt ----------
  const DIVISION = {};
  [['ಬೆಳಗಾವಿ ವಿಭಾಗ', 'Belgaum Bagalkot Bijapur Dharwad Gadag Haveri Uttara_Kannada'],
   ['ಕಲಬುರಗಿ ವಿಭಾಗ', 'Bidar Gulbarga Yadgir Raichur Koppal Bellary Vijayanagara'],
   ['ಬೆಂಗಳೂರು ವಿಭಾಗ', 'Bangalore Bangalore_Rural Ramanagara Chikkaballapur Kolar Tumkur Chitradurga Davangere Shimoga'],
   ['ಮೈಸೂರು ವಿಭಾಗ', 'Mysore Chamrajnagar Mandya Hassan Kodagu Chikmagalur Dakshina_Kannada Udupi']]
    .forEach(([div, ds]) => ds.split(' ').forEach(d => DIVISION[KN.district[d.replace('_', ' ')] || d] = div));
  const divOf = s => {
    const v = {}; s.acs.forEach(i => { const d = DIVISION[cleanD(ACS[i].district)] || 'ಇತರೆ'; v[d] = (v[d] || 0) + ACS[i].nda + ACS[i].inc; });
    return Object.entries(v).sort((a, b) => b[1] - a[1])[0][0];
  };
  const lakh = v => (v / 1e5).toFixed(1) + ' ಲಕ್ಷ';
  const party = p => p === 'nda' ? 'NDA' : 'INC';
  const acLead = i => { const a = ACS[i], d = a.nda - a.inc; return { p: d > 0 ? 'nda' : 'inc', by: Math.abs(d) }; };

  function stats(an, fav) {
    const opp = fav === 'nda' ? 'inc' : 'nda';
    let wasted = { nda: 0, inc: 0 }, submerged = 0, submergedVotes = 0, oppLeadACs = 0;
    an.live.forEach(s => {
      const half = s.tot / 2;
      ['nda', 'inc'].forEach(p => { wasted[p] += s.win === p ? s[p] - half : s[p]; });
      s.acs.forEach(i => {
        if (acLead(i).p === opp) { oppLeadACs++; if (s.win === fav) { submerged++; submergedVotes += ACS[i][opp]; } }
      });
    });
    const oppWins = an.live.filter(s => s.win === opp);
    const favWins = an.live.filter(s => s.win === fav);
    return {
      wasted, submerged, submergedVotes, oppLeadACs,
      oppAvg: oppWins.length ? oppWins.reduce((m, s) => m + s.winShare, 0) / oppWins.length : 0,
      favAvg: favWins.length ? favWins.reduce((m, s) => m + s.winShare, 0) / favWins.length : 0,
      cracked: favWins.filter(s => s.winShare < 0.58).length,
      favSeats: favWins.length, oppSeats: oppWins.length
    };
  }

  function anatomy() {
    const fmt = +document.getElementById('anFmt').value, vsel = document.getElementById('anDir').value, fav = VAR[vsel].fav;
    const opp = fav === 'nda' ? 'inc' : 'nda';
    const ne = analyse(plans[KEYS[fmt].neutral]), ti = analyse(plans[KEYS[fmt][vsel]]);
    const sN = stats(ne, fav), sT = stats(ti, fav);
    const F = party(fav), O = party(opp);
    const gain = sT.favSeats - sN.favSeats;

    // regions
    const regions = {};
    [['n', ne], ['t', ti]].forEach(([tag, an]) => an.live.forEach(s => {
      const d = divOf(s); regions[d] = regions[d] || { n: { nda: 0, inc: 0 }, t: { nda: 0, inc: 0 } };
      regions[d][tag][s.win]++;
    }));
    const regRows = Object.entries(regions).sort().map(([d, r]) => {
      const delta = r.t[fav] - r.n[fav];
      return `<tr><td>${d}</td><td class="num">${r.n.nda}–${r.n.inc}</td><td class="num">${r.t.nda}–${r.t.inc}</td><td class="num" style="color:var(--${delta > 0 ? fav : delta < 0 ? opp : 'muted'})">${delta > 0 ? '+' : ''}${delta} ${F}</td></tr>`;
    }).join('');

    // swing sensitivity
    const swings = [-6, -4, -2, 0, 2, 4, 6];
    const seatsAt = (an, sw) => an.live.filter(s => (fav === 'nda' ? s.share + sw / 100 : (1 - s.share) + sw / 100) > 0.5).length;
    const swingRows = swings.map(sw => `<td class="num">${seatsAt(ne, sw)}</td>`).join('');
    const swingRowsT = swings.map(sw => `<td class="num"><b>${seatsAt(ti, sw)}</b></td>`).join('');
    let breakEven = null;
    for (let sw = 0; sw >= -15; sw -= 0.5) { if (seatsAt(ti, sw) <= seatsAt(ne, sw)) { breakEven = sw; break; } }

    // worked examples: fav-won seats absorbing the most opp-leading ACs
    const ex = ti.live.filter(s => s.win === fav).map(s => ({ s, absorbed: s.acs.filter(i => acLead(i).p === opp) }))
      .filter(x => x.absorbed.length).sort((a, b) => b.absorbed.reduce((m, i) => m + acLead(i).by, 0) - a.absorbed.reduce((m, i) => m + acLead(i).by, 0)).slice(0, 3);
    const packedEx = ti.live.filter(s => s.win === opp).sort((a, b) => b.winShare - a.winShare)[0];
    const acList = s => [...s.acs].sort((a, b) => acLead(b).by - acLead(a).by).map(i => {
      const l = acLead(i); return `<span class="acchip ${l.p}">${ACS[i].name} <span class="num">${party(l.p)} +${(l.by / 1000).toFixed(0)} ಸಾವಿರ</span></span>`;
    }).join('');
    const exHtml = ex.map(({ s, absorbed }) => `
      <div class="exseat">
        <div class="exhead"><b>ಕ್ಷೇತ್ರ ${s.no} · ${s.name}</b><span class="num">${F}ಗೆ ${pct(s.margin)} ಅಂತರದ ಗೆಲುವು</span></div>
        <p class="small">2024ರಲ್ಲಿ ಇದರ ${s.acs.length} ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ${absorbed.length} ಕಡೆ ${O} ಮುಂದಿತ್ತು; ಅಲ್ಲಿನ ಒಟ್ಟು ಮುನ್ನಡೆ ${(absorbed.reduce((m, i) => m + acLead(i).by, 0) / 1000).toFixed(0)} ಸಾವಿರ ಮತಗಳು. ${O} ಸೋಲುವಷ್ಟು ${F} ಪರವಾದ ಕ್ಷೇತ್ರಗಳನ್ನು ಅವುಗಳಿಗೆ ಸೇರಿಸಲಾಗಿದೆ. ಇದೇ ಚದುರಿಸುವುದು (cracking).</p>
        <div class="chips">${acList(s)}</div>
      </div>`).join('') + (packedEx ? `
      <div class="exseat">
        <div class="exhead"><b>ಕ್ಷೇತ್ರ ${packedEx.no} · ${packedEx.name}</b><span class="num">${O}ಗೆ ${pct(packedEx.winShare)} ಮತಗಳೊಂದಿಗೆ ಗೆಲುವು</span></div>
        <p class="small">${O} ಅತ್ಯಂತ ಪ್ರಬಲವಾಗಿರುವ ಪ್ರದೇಶಗಳು ಇಲ್ಲಿ ಸೇರುತ್ತವೆ. ${O} ಈ ಕ್ಷೇತ್ರವನ್ನು ಸುಲಭವಾಗಿ ಗೆಲ್ಲುತ್ತದೆ, ಆದರೆ ಇಲ್ಲಿನ ಅದರ ಸುಮಾರು ${lakh(packedEx[opp] - packedEx.tot / 2)} ಮತಗಳು ಗೆಲುವಿಗೆ ಬೇಕಾದದ್ದಕ್ಕಿಂತ ಹೆಚ್ಚು. ಇದೇ ತುಂಬಿಸುವುದು (packing).</p>
        <div class="chips">${acList(packedEx)}</div>
      </div>` : '');

    document.getElementById('anatomy').innerHTML = `
      <div class="anhead">
        <div><span class="k">${fmt} ಕ್ಷೇತ್ರಗಳ ತಟಸ್ಥ ನಕ್ಷೆ</span><span class="big"><span style="color:var(--nda)">${ne.nN}</span> – <span style="color:var(--inc)">${ne.nI}</span></span></div>
        <span class="arrow">→</span>
        <div><span class="k">ಎಳೆದ ನಕ್ಷೆ: ${VAR[vsel].short}</span><span class="big"><span style="color:var(--nda)">${ti.nN}</span> – <span style="color:var(--inc)">${ti.nI}</span></span></div>
        <p>ಒಂದು ಮತವೂ ಬದಲಾಗದೆ ${F}ಗೆ <b>${gain} ಸ್ಥಾನಗಳ</b> ಲಾಭ. ಎರಡೂ ನಕ್ಷೆಗಳು ಒಂದೇ ನಿಯಮಗಳನ್ನು ಪಾಲಿಸುತ್ತವೆ: ${fmt} ಕ್ಷೇತ್ರಗಳು, ಪ್ರತಿಯೊಂದೂ ಒಂದೇ ತುಂಡು, ಗಾತ್ರ ಸರಾಸರಿಯ ±10% ಒಳಗೆ. <button id="anShow">ಈ ಎರಡು ನಕ್ಷೆಗಳನ್ನು ಅಕ್ಕಪಕ್ಕದಲ್ಲಿ ತೋರಿಸಿ</button></p>
      </div>

      <div class="steps">
        <div class="step">
          <span class="stepno">1</span>
          <div><h3>${O} ಮತಗಳ ಬೆಲೆ ಕಡಿಮೆ ಮಾಡುವುದು</h3>
          <p>ಸೋತ ಅಭ್ಯರ್ಥಿಗೆ ಬಿದ್ದ ಪ್ರತಿ ಮತ, ಮತ್ತು ಗೆದ್ದವರಿಗೆ 50% ಮೀರಿ ಬಿದ್ದ ಪ್ರತಿ ಮತ ವ್ಯರ್ಥವಾಗುತ್ತದೆ. ವಾಲಿಸಿದ ನಕ್ಷೆಯು ${O}ಯ ವ್ಯರ್ಥ ಮತಗಳನ್ನು ಹೆಚ್ಚಿಸಿ ${F}ಯದನ್ನು ಕಡಿಮೆ ಮಾಡುತ್ತದೆ.</p>
          <table class="tbl"><thead><tr><th></th><th>ತಟಸ್ಥ</th><th>ವಾಲಿಸಿದ್ದು</th></tr></thead><tbody>
            <tr><td>${O} ವ್ಯರ್ಥ ಮತಗಳು</td><td class="num">${lakh(sN.wasted[opp])}</td><td class="num"><b>${lakh(sT.wasted[opp])}</b></td></tr>
            <tr><td>${F} ವ್ಯರ್ಥ ಮತಗಳು</td><td class="num">${lakh(sN.wasted[fav])}</td><td class="num"><b>${lakh(sT.wasted[fav])}</b></td></tr>
            <tr><td>ದಕ್ಷತೆಯ ಅಂತರ</td><td class="num">${pct(Math.abs(ne.eg))} → ${ne.eg > 0 ? 'INC' : 'NDA'}</td><td class="num"><b>${pct(Math.abs(ti.eg))} → ${ti.eg > 0 ? 'INC' : 'NDA'}</b></td></tr>
          </tbody></table>
          ${Math.abs(ti.eg) < Math.abs(ne.eg) ? `<p class="small">ತಟಸ್ಥ ನಕ್ಷೆಯೂ NDA ಕಡೆಗೆ ಸ್ವಲ್ಪ ವಾಲುತ್ತದೆ. INCಯ 2024ರ ಮತಗಳು ಕಲಬುರಗಿ ವಿಭಾಗ ಮತ್ತು ಬೆಂಗಳೂರಿನ ಕೆಲವು ಭಾಗಗಳಲ್ಲಿ ಕೇಂದ್ರೀಕೃತವಾಗಿವೆ, ಹಾಗಾಗಿ ಅಡಕವಾದ ಗಡಿಗಳು INCಯ ಹೆಚ್ಚು ಮತಗಳನ್ನು ವ್ಯರ್ಥ ಮಾಡುತ್ತವೆ. ಈ ನಕ್ಷೆಯು ಆ ಸಹಜ ಒಲವನ್ನು ತಿರುಗಿಸುವುದಕ್ಕಿಂತ ಹೆಚ್ಚಾಗಿ ರದ್ದು ಮಾಡುತ್ತದೆ.</p>` : ''}</div>
        </div>
        <div class="step">
          <span class="stepno">2</span>
          <div><h3>${O} ಪ್ರದೇಶಗಳನ್ನು ಚದುರಿಸುವುದು</h3>
          <p>2024ರಲ್ಲಿ 224 ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ${sT.oppLeadACs} ಕಡೆ ${O} ಮುನ್ನಡೆ ಪಡೆದಿತ್ತು. ವಾಲಿಸಿದ ನಕ್ಷೆಯು ಅವುಗಳಲ್ಲಿ ಹಲವನ್ನು ${F} ಗೆಲ್ಲುವ ಕ್ಷೇತ್ರಗಳಿಗೆ ಸೇರಿಸುತ್ತದೆ. ಹಾಗಾಗಿ ಆ ${O} ಮುನ್ನಡೆಗಳು ಸ್ಥಾನಗಳಾಗಿ ಬದಲಾಗುವುದಿಲ್ಲ.</p>
          <table class="tbl"><thead><tr><th></th><th>ತಟಸ್ಥ</th><th>ವಾಲಿಸಿದ್ದು</th></tr></thead><tbody>
            <tr><td>${F} ಗೆಲ್ಲುವ ಕ್ಷೇತ್ರಗಳಿಗೆ ಸೇರಿಸಿದ ${O} ಪರವಾದ ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳು</td><td class="num">${sN.submerged}</td><td class="num"><b>${sT.submerged}</b></td></tr>
            <tr><td>ಆ ಕ್ಷೇತ್ರಗಳಲ್ಲಿನ ${O} ಮತಗಳು</td><td class="num">${lakh(sN.submergedVotes)}</td><td class="num"><b>${lakh(sT.submergedVotes)}</b></td></tr>
          </tbody></table></div>
        </div>
        <div class="step">
          <span class="stepno">3</span>
          <div><h3>ಚದುರಿಸಲಾಗದ್ದನ್ನು ತುಂಬಿಸುವುದು</h3>
          <p>${O} ಅತ್ಯಂತ ಪ್ರಬಲವಾಗಿರುವ ಪ್ರದೇಶಗಳು ವಿಭಜಿಸಲಾಗದಷ್ಟು ದೊಡ್ಡವು. ಹಾಗಾಗಿ ಅವುಗಳನ್ನು ಕಡಿಮೆ ಸಂಖ್ಯೆಯ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ಗುಂಪು ಮಾಡಲಾಗುತ್ತದೆ; ${O} ಅವುಗಳನ್ನು ಅಗತ್ಯಕ್ಕಿಂತ ಹೆಚ್ಚು ಸುಲಭವಾಗಿ ಗೆಲ್ಲುತ್ತದೆ. ಮತಗಳು ಸಾಕಷ್ಟು ಸಮನಾಗಿರುವ ಕರ್ನಾಟಕದಲ್ಲಿ, ಪ್ರತಿ ಕ್ಷೇತ್ರಕ್ಕೆ ಕೆಲವು ಹೆಚ್ಚುವರಿ ಅಂಶಗಳೇ ಸಾಕು.</p>
          <table class="tbl"><thead><tr><th></th><th>ತಟಸ್ಥ</th><th>ವಾಲಿಸಿದ್ದು</th></tr></thead><tbody>
            <tr><td>${O} ಸ್ಥಾನಗಳು</td><td class="num">${sN.oppSeats}</td><td class="num"><b>${sT.oppSeats}</b></td></tr>
            <tr><td>${O} ಗೆಲ್ಲುವಲ್ಲಿ ಅದರ ಸರಾಸರಿ ಮತಪಾಲು</td><td class="num">${pct(sN.oppAvg)}</td><td class="num"><b>${pct(sT.oppAvg)}</b></td></tr>
          </tbody></table></div>
        </div>
        <div class="step">
          <span class="stepno">4</span>
          <div><h3>${F} ಮತಗಳನ್ನು ತೆಳುವಾಗಿ ಹರಡುವುದು</h3>
          <p>ಪ್ರತಿ ${F} ಕ್ಷೇತ್ರದಲ್ಲೂ ಸುರಕ್ಷಿತ ಆದರೆ ಸಣ್ಣ ಬಹುಮತವೇ ಗುರಿ. ಅದನ್ನು ಮೀರಿದ ಮತಗಳು ಪಕ್ಕದ ಕ್ಷೇತ್ರದಲ್ಲಿ ಹೆಚ್ಚು ಉಪಯೋಗಕ್ಕೆ ಬರುತ್ತವೆ.</p>
          <table class="tbl"><thead><tr><th></th><th>ತಟಸ್ಥ</th><th>ವಾಲಿಸಿದ್ದು</th></tr></thead><tbody>
            <tr><td>${F} ಸ್ಥಾನಗಳು</td><td class="num">${sN.favSeats}</td><td class="num"><b>${sT.favSeats}</b></td></tr>
            <tr><td>${F} ಗೆಲ್ಲುವಲ್ಲಿ ಅದರ ಸರಾಸರಿ ಮತಪಾಲು</td><td class="num">${pct(sN.favAvg)}</td><td class="num"><b>${pct(sT.favAvg)}</b></td></tr>
            <tr><td>58%ಕ್ಕಿಂತ ಕಡಿಮೆ ಮತಗಳೊಂದಿಗೆ ಗೆದ್ದ ${F} ಸ್ಥಾನಗಳು</td><td class="num">${sN.cracked}</td><td class="num"><b>${sT.cracked}</b></td></tr>
          </tbody></table></div>
        </div>
      </div>

      <div class="twocol">
        <div class="card"><h3>ಸ್ಥಾನಗಳು ಎಲ್ಲಿಂದ ಬಂದವು</h3>
          <p class="small">ಹೆಚ್ಚಿನ ಮತಗಳು ಯಾವ ಕಂದಾಯ ವಿಭಾಗದಿಂದ ಬಂದಿವೆ ಎಂಬುದರ ಪ್ರಕಾರ ಕ್ಷೇತ್ರಗಳನ್ನು ಗುಂಪು ಮಾಡಲಾಗಿದೆ. NDA–INC.</p>
          <div style="overflow-x:auto"><table class="tbl wide"><thead><tr><th>ವಿಭಾಗ</th><th>ತಟಸ್ಥ</th><th>ವಾಲಿಸಿದ್ದು</th><th>ಬದಲಾವಣೆ</th></tr></thead><tbody>${regRows}</tbody></table></div>
        </div>
        <div class="card"><h3>ವಾಲಿಕೆ ಎಷ್ಟು ದುರ್ಬಲ</h3>
          <p class="small">ರಾಜ್ಯದಾದ್ಯಂತ ಮತಗಳು ಸಮಾನವಾಗಿ ${F} ಕಡೆಗೆ (+) ಅಥವಾ ${F} ವಿರುದ್ಧ (−) ಪಲ್ಲಟವಾದರೆ ${F}ಗೆ ಸಿಗುವ ಸ್ಥಾನಗಳು, ಶೇಕಡಾ ಅಂಶಗಳಲ್ಲಿ.</p>
          <div style="overflow-x:auto"><table class="tbl wide"><thead><tr><th>ಮತ ಪಲ್ಲಟ</th>${swings.map(s => `<th class="num">${s > 0 ? '+' : ''}${s}</th>`).join('')}</tr></thead>
            <tbody><tr><td>ತಟಸ್ಥ</td>${swingRows}</tr><tr><td>ವಾಲಿಸಿದ್ದು</td>${swingRowsT}</tr></tbody></table></div>
          <p class="small">${breakEven !== null ? `${F} ವಿರುದ್ಧ ಸುಮಾರು ${Math.abs(breakEven)} ಅಂಶಗಳ ಮತ ಪಲ್ಲಟವಾದ ನಂತರವೇ, ವಾಲಿಸಿದ ನಕ್ಷೆಯು ತಟಸ್ಥ ನಕ್ಷೆಗಿಂತ ${F}ಗೆ ಹೆಚ್ಚು ಸ್ಥಾನ ಕೊಡುವುದು ನಿಲ್ಲುತ್ತದೆ.` : `${F} ವಿರುದ್ಧ 15 ಅಂಶಗಳ ಮತ ಪಲ್ಲಟವಾದರೂ ವಾಲಿಸಿದ ನಕ್ಷೆಯ ಲಾಭ ಉಳಿಯುತ್ತದೆ.`} ನಕ್ಷೆಯನ್ನು ವಾಲಿಸುವುದೆಂದರೆ ಸುರಕ್ಷಿತ ಕ್ಷೇತ್ರಗಳನ್ನು ಕೊಟ್ಟು ಅಲ್ಪ ಅಂತರದ ಹಲವು ಕ್ಷೇತ್ರಗಳನ್ನು ಪಡೆಯುವುದು. ಆ ಮಿತಿ ಮೀರಿದ ಪಲ್ಲಟವಾದರೆ ವಾಲಿಸಿದ ನಕ್ಷೆಯೇ ತನ್ನ ಕಡೆಯ ಸ್ಥಾನಗಳನ್ನು ಕಳೆಯುತ್ತದೆ. ಹಾಗಾಗಿ ಮತಗಳು ಸಾಕಷ್ಟು ಸ್ಥಿರವಾಗಿದ್ದಾಗ ಮಾತ್ರ ವಾಲಿಕೆ ಒಂದು ಪಕ್ಷಕ್ಕೆ ಹೆಚ್ಚು ರಕ್ಷಣೆ ಕೊಡುತ್ತದೆ.</p>
        </div>
      </div>

      <h3>ಈ ನಕ್ಷೆಯಿಂದ ಉದಾಹರಣೆಗಳು</h3>
      <p class="small">ಪ್ರತಿ ಚೌಕವೂ 2024ರ ಒಂದು ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರ ಮತ್ತು ಅಲ್ಲಿ ಮುಂದಿದ್ದ ಪಕ್ಷವನ್ನು ತೋರಿಸುತ್ತದೆ. ಪೂರ್ಣ ಅಂಕಿಗಳಿಗೆ ಮೇಲಿನ ನಕ್ಷೆಗಳಲ್ಲಿ ಕ್ಷೇತ್ರದ ಮೇಲೆ ಮೌಸ್ ಇಡಿ.</p>
      <div class="exgrid">${exHtml}</div>`;
    writeup(fmt);
    document.getElementById('anShow').addEventListener('click', () => {
      setPlan(A, KEYS[fmt].neutral); setPlan(B, KEYS[fmt][vsel]);
      document.querySelector('.verdict').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }

  function updateAll() { if (A.an && B.an) { updateVerdict(); updateSeatList(); } }

  const A = makePanel(document.getElementById('pA'), 'A', 'current');
  const B = makePanel(document.getElementById('pB'), 'B', 'nda');
  render(A); render(B); updateAll(); updateExamples(); drawHist(42); anatomy();  document.querySelectorAll('#histFmt button').forEach(b => b.addEventListener('click', () => drawHist(+b.dataset.f)));
  ['anFmt', 'anDir'].forEach(id => document.getElementById(id).addEventListener('change', anatomy));
  segToggle('ndaFmt', 42, fmt => stratSection('nda', fmt));
  segToggle('incFmt', 42, incSection);
  segToggle('cmpFmt', 42, compareSection);
  init336();
  if (window.LANG_PLACE) window.LANG_PLACE();

  // ---------- 336 assembly seats from polling-station blocks ----------
  async function init336() {
    let S;
    try { S = await fetch('blocks336lb.json').then(r => r.json()); }
    catch (e) { document.getElementById('s336Map').innerHTML = '<p class="small">ಮತಗಟ್ಟೆ ದತ್ತಾಂಶವನ್ನು ಲೋಡ್ ಮಾಡಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲು ಪುಟವನ್ನು ರೀಲೋಡ್ ಮಾಡಿ.</p>'; return; }
    const NAMES = KN.seats;          // labels per map
    const RES = await fetch('reservation336.json').then(r => r.json()).catch(() => null);      // SC and ST seats per map
    const lakh = v => (v / 1e5).toFixed(v < 1e6 ? 2 : 1) + ' ಲಕ್ಷ';
    const esc = t => String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const TOTB = S.blocks.reduce((m, b) => m + b.nda + b.inc, 0), TOTP = S.blocks.reduce((m, b) => m + b.pop, 0);   // votes; census people
    let scen = 'lb', lvl = 'ac';
    // map: one layer of blocks per geometry. 'lb' = the neutral map, built from whole panchayats, towns and wards (loaded first);
    // 'main' = booth groups used by the NDA- and INC-tilted maps (loaded when one of them is first shown)
    const svg = el('svg', { viewBox: `0 0 ${S.W} ${S.H}`, class: 'main', role: 'img', 'aria-label': 'ಕ್ಷೇತ್ರವಾರು ಬಣ್ಣ ಹಚ್ಚಿದ ಕರ್ನಾಟಕದ ಮತಗಟ್ಟೆ ಪ್ರದೇಶಗಳು' });
    const box = document.getElementById('s336Map'); box.innerHTML = ''; box.appendChild(svg);
    const ACN = new Map(ACS.map(a => [a.id, a]));
    function mkLayer(D) {
      const g = el('g', {}, svg), gBase = el('g', {}, g), gSel = el('g', { class: 'selg' }, g);
      const BL = D.blocks, paths = BL.map((b, i) => { const p = el('path', { d: b.d, class: 'ac' }, gBase); p.dataset.i = i; return p; });
      const GRP = {};   // group of current ACs each block belongs to, per scenario
      Object.entries(D.plans.groups || {}).forEach(([sc, gs]) => { const m = new Map(); gs.forEach(gr => gr.forEach(a => m.set(a, gr))); GRP[sc] = m; });
      return { g, gBase, gSel, BL, paths, plans: D.plans, GRP, audit: D.audit };
    }
    const LY = { lb: mkLayer(S) };
    let mainP = null;
    const loadMain = () => mainP || (mainP = fetch('blocks336.json').then(r => r.json()).then(D => { LY.main = mkLayer(D); LY.main.g.style.display = 'none'; return LY.main; }).catch(e => { mainP = null; throw e; }));
    // summary of a map without needing its geometry: the neutral map is analysed live, the tilted maps come precomputed
    const stat = (sc, lv) => sc === 'lb' ? get('lb', lv) : S.others[sc][lv];
    const lay = sc => sc === 'lb' ? LY.lb : LY.main, pk = sc => sc === 'lb' ? 'neutral' : sc;
    const grpSeats = (sc, g) => { const L = lay(sc), ids = new Set(g); const s = new Set(); L.BL.forEach((b, i) => { if (ids.has(b.ac)) s.add(L.plans.acs[pk(sc)][i]); }); return s.size; };

    function seatsOf(sc, lv) {
      const L = lay(sc), acp = L.plans.acs[pk(sc)];
      return lv === 'ac' ? acp : acp.map(a => L.plans.pcs[pk(sc)][a]);
    }
    function an336(sc, lv) {
      const BL = lay(sc).BL;
      const plan = seatsOf(sc, lv); const K = Math.max(...plan) + 1;
      const st = Array.from({ length: K }, (_, k) => ({ k, nda: 0, inc: 0, pop: 0, n: 0, sx: 0, sy: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, from: new Map(), dist: new Map() }));
      plan.forEach((k, i) => { const b = BL[i], s = st[k], v = b.pop, a = ACN.get(b.ac);
        s.nda += b.nda; s.inc += b.inc; s.pop += b.pop; s.n++; s.sx += b.cx * v; s.sy += b.cy * v;
        s.x0 = Math.min(s.x0, b.cx); s.x1 = Math.max(s.x1, b.cx); s.y0 = Math.min(s.y0, b.cy); s.y1 = Math.max(s.y1, b.cy);
        const key = lv === 'ac' ? b.ac : (a ? a.ls : '?');
        s.from.set(key, (s.from.get(key) || 0) + v);
        const dn = a ? a.district.replace(/\*/g, '') : '?'; s.dist.set(dn, (s.dist.get(dn) || 0) + v); });
      let wN = 0, wI = 0;
      st.forEach(s => { s.tot = s.nda + s.inc; s.win = s.nda > s.inc ? 'nda' : 'inc'; s.share = s.nda / s.tot; s.margin = Math.abs(s.nda - s.inc) / s.tot;
        s.cx = s.sx / s.pop; s.cy = s.sy / s.pop;
        s.fromList = [...s.from.entries()].sort((x, y) => y[1] - x[1]).map(([key, v]) => ({ key, name: lv === 'ac' ? (ACN.get(key) ? ACN.get(key).name : 'AC ' + key) : key, f: v / s.pop }));
        s.districts = [...s.dist.entries()].sort((x, y) => y[1] - x[1]).map(e => e[0]);
        const h = s.tot / 2; if (s.win === 'nda') { wN += s.nda - h; wI += s.inc; } else { wI += s.inc - h; wN += s.nda; } });
      // numbering north to south, names from the main source constituency
      [...st].sort((a, b) => (Math.round(a.cy / 12) - Math.round(b.cy / 12)) || (a.cx - b.cx)).forEach((s, r) => { s.no = r + 1; });
      const byBase = new Map();
      [...st].sort((a, b) => a.no - b.no).forEach(s => { const base = s.fromList[0].name.replace(/\s*\((SC|ST)\)/, ''); s.base = base; if (!byBase.has(base)) byBase.set(base, []); byBase.get(base).push(s); });
      byBase.forEach(arr => arr.forEach((s, j) => { s.name = arr.length > 1 ? `${s.base} ${j + 1}` : s.base; }));
      if (NAMES && NAMES[sc] && lv === 'ac') st.forEach(s => { s.name = NAMES[sc][s.k]; s.labelled = true; });
      if (RES && RES[sc] && lv === 'ac') st.forEach(s => { s.res = RES[sc][s.k] || ''; });
      // tones
      const nb = st.map(() => new Set());
      plan.forEach((k, i) => BL[i].adj.forEach(j => { if (plan[j] !== k) nb[k].add(plan[j]); }));
      const tone = new Array(K).fill(-1);
      [...st.keys()].sort((a, b) => nb[b].size - nb[a].size).forEach(k => {
        const used = new Set([...nb[k]].filter(t => st[t].win === st[k].win).map(t => tone[t]));
        let t = 0; while (used.has(t) && t < 3) t++; tone[k] = t;
      });
      const nN = st.filter(s => s.win === 'nda').length;
      return { plan, st, K, tone, nN, nI: K - nN, eg: (wN - wI) / TOTB, narrow: st.filter(s => s.margin < 0.05).length };
    }
    const cache = {};
    const get = (sc, lv) => cache[sc + lv] || (cache[sc + lv] = an336(sc, lv));

    // ---- selection ----
    const title = s => (s.labelled ? '' : `#${s.no} `) + esc(s.name) + (s.res ? ` <span class="small">(${s.res === 'SC' ? 'ಎಸ್‌ಸಿ' : 'ಎಸ್‌ಟಿ'})</span>` : '');
    let pick = null;
    function applyPick() {
      const A = get(scen, lvl), L = lay(scen), PC = L.plans.pcs[pk(scen)];
      svg.classList.toggle('dim', pick !== null);
      L.paths.forEach((p, i) => { const on = pick !== null && A.plan[i] === pick; p.classList.toggle('hl', on);
        if (on && p.parentNode !== L.gSel) L.gSel.appendChild(p); else if (!on && p.parentNode !== L.gBase) L.gBase.appendChild(p); });
      const card = document.getElementById('s336Pick');
      document.querySelectorAll('#s336List tr[data-k]').forEach(r => r.classList.toggle('on', +r.dataset.k === pick));
      if (pick === null) { card.innerHTML = '<p class="small">ಯಾವ ಕ್ಷೇತ್ರವನ್ನೂ ಆರಿಸಿಲ್ಲ. ನಕ್ಷೆಯಲ್ಲಿ ಅಥವಾ ಕೆಳಗಿನ ಪಟ್ಟಿಯಲ್ಲಿ ಒಂದು ಕ್ಷೇತ್ರದ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.</p>'; return; }
      const s = A.st[pick];
      let extra;
      if (lvl === 'ac') {
        const P = get(scen, 'pc'), ps = P.st[PC[pick]];
        const g = L.GRP[pk(scen)] && L.GRP[pk(scen)].get(s.fromList[0].key);
        extra = `<span>ಲೋಕಸಭಾ ಕ್ಷೇತ್ರ: <b>#${ps.no} ${esc(ps.name)}</b>.</span>` +
          (g ? `<span>ಈ ಗುಂಪಿನಿಂದ ಮಾಡಿದ್ದು: ${g.map(a => esc(ACN.get(a) ? ACN.get(a).name : a)).join(' + ')}. ಇದನ್ನು ${grpSeats(scen, g)} ಹೊಸ ಕ್ಷೇತ್ರಗಳಾಗಿ ವಿಭಜಿಸಲಾಗಿದೆ.</span>` : '');
      } else {
        const Aac = get(scen, 'ac'), kids = Aac.st.filter(x => PC[x.k] === pick).sort((a, b) => a.no - b.no);
        extra = `<span>ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳು (${kids.length}): ${kids.map(title).join(', ')}.</span>`;
      }
      card.innerHTML = `<h4>${title(s)} <span class="small">· ${lvl === 'ac' ? 'ವಿಧಾನಸಭಾ' : 'ಲೋಕಸಭಾ'} ಕ್ಷೇತ್ರ</span></h4>
        <span><b class="w-${s.win}">${s.win === 'nda' ? 'NDA' : 'INC'}</b>ಗೆ ${pct(s.margin)} ಅಂತರದ ಗೆಲುವು · NDA ${fmtIN(Math.round(s.nda))}, INC ${fmtIN(Math.round(s.inc))}</span>
        <span>ಸುಮಾರು ${lakh(s.pop)} ಜನರು (2011ರ ಜನಗಣತಿ) · 2024ರಲ್ಲಿ ${lakh(s.tot)} NDA + INC ಮತಗಳು${s.res ? ` · ${s.res === 'SC' ? 'ಪರಿಶಿಷ್ಟ ಜಾತಿಗೆ' : 'ಪರಿಶಿಷ್ಟ ಪಂಗಡಕ್ಕೆ'} ಮೀಸಲು` : ''} · ${esc(s.districts.join(', '))}</span>
        <span>ಈಗಿನ ಈ ಕ್ಷೇತ್ರಗಳಿಂದ: ${s.fromList.map(f => `${esc(f.name)} ${pct(f.f, 0)}`).join(', ')}</span>${extra}`;
    }
    function setPick(k, fromList) {
      pick = (k === pick && !fromList) ? null : k; applyPick();
    }
    svg.addEventListener('click', ev => {
      const t = ev.target;
      if (t.classList && t.classList.contains('ac') && t.dataset.i) setPick(get(scen, lvl).plan[+t.dataset.i]); else setPick(null);
    });
    svg.addEventListener('pointermove', ev => {
      const t = ev.target; if (!t.classList || !t.classList.contains('ac')) { hideTip(); return; }
      const i = +t.dataset.i, b = lay(scen).BL[i], A = get(scen, lvl), s = A.st[A.plan[i]];
      showTip(ev, `<b>${title(s)}</b> <span class="mono">${lvl === 'ac' ? 'ವಿಧಾನಸಭೆ' : 'ಲೋಕಸಭೆ'}</span><br>
        <b>${s.win.toUpperCase()}</b>ಗೆ ${pct(s.margin)} ಮುನ್ನಡೆ · NDA ${pct(s.share)}<br><span class="mono">≈ ${lakh(s.pop)} ಜನರು</span>
        <hr style="border:0;border-top:1px solid currentColor;opacity:.3;margin:6px 0"><span class="small">ಈಗಿನ ಕ್ಷೇತ್ರ: ${esc(ACN.get(b.ac) ? ACN.get(b.ac).name : 'AC ' + b.ac)}. ${b.booths} ಮತಗಟ್ಟೆಗಳ ${scen === 'lb' ? 'ಪಂಚಾಯಿತಿ, ಪಟ್ಟಣ ಅಥವಾ ವಾರ್ಡ್ ತುಣುಕು' : 'ಗುಂಪು'}. ಕ್ಷೇತ್ರವನ್ನು ಆರಿಸಲು ಕ್ಲಿಕ್ ಮಾಡಿ.</span>`);
    });
    svg.addEventListener('pointerleave', hideTip);
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && pick !== null) setPick(null); });

    // ---- seat-by-seat list ----
    const findBox = document.getElementById('s336Find'), sortSel = document.getElementById('s336Sort');
    function renderList() {
      const A = get(scen, lvl), q = findBox.value.trim().toLowerCase();
      const P = lvl === 'ac' ? get(scen, 'pc') : null, Aac = lvl === 'pc' ? get(scen, 'ac') : null;
      let rows = A.st.filter(s => !q || (s.name + ' ' + s.districts.join(' ') + ' ' + s.fromList.map(f => f.name).join(' ') + ' ' + (lvl === 'ac' ? NAMES_EN[scen][s.k] : '') + ' ' + s.districts.map(d => EN_OF[d] || '').join(' ') + ' ' + s.fromList.map(f => lvl === 'ac' ? (ACN.get(f.key) || {}).en : EN_OF[f.key]).join(' ')).toLowerCase().includes(q));
      const by = { no: (a, b) => a.no - b.no, nda: (a, b) => b.share - a.share, margin: (a, b) => a.margin - b.margin, votes: (a, b) => b.pop - a.pop }[sortSel.value];
      rows.sort(by);
      const nm = { lb: 'ತಟಸ್ಥ ನಕ್ಷೆ', nda: 'NDA ಕಡೆಗೆ ವಾಲಿಸಿದ ನಕ್ಷೆ', inc: 'INC ಕಡೆಗೆ ವಾಲಿಸಿದ ನಕ್ಷೆ' }[scen];
      const PC = lay(scen).plans.pcs[pk(scen)];
      document.getElementById('s336ListTitle').textContent = `${A.K} ${lvl === 'ac' ? 'ವಿಧಾನಸಭಾ' : 'ಲೋಕಸಭಾ'} ಕ್ಷೇತ್ರಗಳು · ${nm}`;
      document.getElementById('s336Count').textContent = q ? `${A.K}ರಲ್ಲಿ ${rows.length} ತೋರಿಸಲಾಗಿದೆ` : `ಸರಾಸರಿ: ಪ್ರತಿ ಕ್ಷೇತ್ರಕ್ಕೆ ≈ ${lakh(TOTP / A.K)} ಜನರು`;
      document.getElementById('s336List').innerHTML = `<thead><tr><th>ಸಂ.</th><th>ಕ್ಷೇತ್ರ</th><th>ಜಿಲ್ಲೆ</th><th>${lvl === 'ac' ? 'ಈಗಿನ ಯಾವ ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳಿಂದ' : 'ಈಗಿನ ಯಾವ ಲೋಕಸಭಾ ಕ್ಷೇತ್ರಗಳಿಂದ'}</th><th class="num">ಜನರು</th><th class="num">ಮತಗಳು</th><th class="num">NDA %</th><th class="num">ಫಲಿತಾಂಶ</th>${lvl === 'ac' ? '<th>ಲೋಕಸಭಾ ಕ್ಷೇತ್ರ</th>' : ''}</tr></thead><tbody>` +
        rows.map(s => `<tr data-k="${s.k}" tabindex="0"${s.k === pick ? ' class="on"' : ''}><td class="num">${s.no}</td><td>${esc(s.name)}${s.res ? ` <span class="small">(${s.res === 'SC' ? 'ಎಸ್‌ಸಿ' : 'ಎಸ್‌ಟಿ'})</span>` : ''}</td><td>${esc(s.districts.join(', '))}</td>
          <td class="from">${s.fromList.map(f => `${esc(f.name)} ${pct(f.f, 0)}`).join(', ')}</td><td class="num">${lakh(s.pop)}</td><td class="num">${lakh(s.tot)}</td><td class="num">${pct(s.share)}</td>
          <td class="num"><span class="w-${s.win}">${s.win === 'nda' ? 'NDA' : 'INC'}</span> +${(100 * s.margin).toFixed(1)}</td>${lvl === 'ac' ? `<td>${(ps => `#${ps.no} ${esc(ps.name)}`)(P.st[PC[s.k]])}</td>` : ''}</tr>`).join('') + '</tbody>';
    }
    document.getElementById('s336List').addEventListener('click', ev => { const r = ev.target.closest('tr[data-k]'); if (r) { setPick(+r.dataset.k, true); document.getElementById('s336Map').scrollIntoView({ block: 'center', behavior: 'smooth' }); } });
    document.getElementById('s336List').addEventListener('keydown', ev => { const r = ev.target.closest('tr[data-k]'); if (r && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); setPick(+r.dataset.k, true); } });
    findBox.addEventListener('input', renderList); sortSel.addEventListener('change', renderList);

    function render() {
      const A = get(scen, lvl), L = lay(scen);
      Object.values(LY).forEach(x => { x.g.style.display = x === L ? '' : 'none'; });
      L.paths.forEach((p, i) => { const k = A.plan[i]; p.style.fill = `var(--${A.st[k].win}-${A.tone[k] + 1})`; });
      pick = null; applyPick(); renderList();
      const ref = lvl === 'ac'
        ? `ಇಂದಿನ 224 ಕ್ಷೇತ್ರಗಳು: NDA ಮುನ್ನಡೆ ${ACS.filter(a => a.nda > a.inc).length}, INC ಮುನ್ನಡೆ ${ACS.filter(a => a.inc > a.nda).length}`
        : `ಇಂದಿನ 224 ಕ್ಷೇತ್ರಗಳಿಂದ ಮಾಡಿದ 42 ಕ್ಷೇತ್ರಗಳ ತಟಸ್ಥ ನಕ್ಷೆ: ${analyse(plans.neutral).nN}–${analyse(plans.neutral).nI}`;
      document.getElementById('s336Score').innerHTML = `
        <div><span class="n nda">${A.nN}</span><span class="lbl">NDA (ಒಟ್ಟು ${A.K})</span></div>
        <div><span class="n inc">${A.nI}</span><span class="lbl">INC (ಒಟ್ಟು ${A.K})</span></div>
        <div><span class="lbl" style="max-width:16em">${ref}</span></div>`;
    }
    // table + text (tilted maps from precomputed summaries, so their geometry can load later)
    const sc3 = ['lb', 'nda', 'inc'], nm = { lb: 'ತಟಸ್ಥ <span class="small">(ಪಂಚಾಯಿತಿಗಳನ್ನು ಒಡೆಯದೆ)</span>', nda: 'NDA ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು', inc: 'INC ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು' };
    const R = Object.fromEntries(sc3.map(s => [s, { ac: stat(s, 'ac'), pc: stat(s, 'pc') }]));
    const ENS = S.ens, qq = (a, p) => a[Math.min(a.length - 1, Math.round(p * (a.length - 1)))];
    document.getElementById('s336Table').innerHTML = `
      <thead><tr><th>ಸನ್ನಿವೇಶ</th><th class="num">ವಿಧಾನಸಭೆ (336)</th><th class="num">ವಿಧಾನಸಭೆ ದಕ್ಷತೆಯ ಅಂತರ</th><th class="num">ಲೋಕಸಭೆ (42)</th><th class="num">ಲೋಕಸಭೆ ದಕ್ಷತೆಯ ಅಂತರ</th></tr></thead>
      <tbody>
        <tr><td>ಇಂದು · 224 / 28 ಕ್ಷೇತ್ರಗಳು</td><td class="num">${ACS.filter(a => a.nda > a.inc).length}–${ACS.filter(a => a.inc > a.nda).length} (224)</td><td class="num">—</td><td class="num">${analyse(plans.current).nN}–${analyse(plans.current).nI} (28)</td><td class="num">${pct(Math.abs(analyse(plans.current).eg))} → NDA</td></tr>
        ${sc3.map(s => `<tr><td>${nm[s]}</td><td class="num">${R[s].ac.nN}–${R[s].ac.nI}</td><td class="num">${pct(Math.abs(R[s].ac.eg))} → ${R[s].ac.eg > 0 ? 'INC' : 'NDA'}</td><td class="num">${R[s].pc.nN}–${R[s].pc.nI}</td><td class="num">${pct(Math.abs(R[s].pc.eg))} → ${R[s].pc.eg > 0 ? 'INC' : 'NDA'}</td></tr>`).join('')}
        ${ENS ? `<tr><td class="small">ಇದೇ ರೀತಿ ಎಳೆದ ತಟಸ್ಥ ನಕ್ಷೆಗಳು (${ENS.neutral.n}), 5–95 ಶೇಕಡಾವಾರು ವ್ಯಾಪ್ತಿ, NDA ಸ್ಥಾನಗಳು</td><td class="num">${qq(ENS.neutral.ac, .05)}–${qq(ENS.neutral.ac, .95)}</td><td class="num">—</td><td class="num">${qq(ENS.neutral.pc, .05)}–${qq(ENS.neutral.pc, .95)}</td><td class="num">—</td></tr>` : ''}
        <tr><td class="small">ಹೋಲಿಕೆಗೆ: ಇಂದಿನ 224ರಿಂದ ಮಾಡಿದ 42 ಕ್ಷೇತ್ರಗಳು (NDA ಗರಿಷ್ಠ / INC ಗರಿಷ್ಠ)</td><td class="num">—</td><td class="num">—</td><td class="num small">${analyse(plans.ndaC).nN}–${analyse(plans.ndaC).nI} / ${analyse(plans.incC).nN}–${analyse(plans.incC).nI}</td><td class="num">—</td></tr>
      </tbody>`;
    const n = R.lb, d = R.nda, c = R.inc, o = S.others.neutral.ac, au = S.audit || {};
    const pcN = analyse(plans.ndaC).nN, pcI = analyse(plans.incC).nI;
    const gsum = gs => { const c = [1, 2, 3].map(k => gs.filter(g => g.length === k).length); const xd = gs.filter(g => new Set(g.map(a => ACN.get(a) && ACN.get(a).district)).size > 1).length;
      return `${gs.length} ಗುಂಪುಗಳು (ಒಂದೇ ಕ್ಷೇತ್ರದವು ${c[0]}, ಎರಡರವು ${c[1]}, ಮೂರರವು ${c[2]}${xd ? `; ಜಿಲ್ಲೆಯೊಳಗೆ ವಿಭಜನೆ ಹೊಂದದ ಕಾರಣ ಜಿಲ್ಲಾ ಗಡಿ ದಾಟುವವು ${xd}` : '; ಯಾವುದೂ ಜಿಲ್ಲಾ ಗಡಿ ದಾಟುವುದಿಲ್ಲ'})`; };
    const gtext = `<p><b>ಗುಂಪುಗಳನ್ನು ಹೇಗೆ ಆರಿಸಲಾಯಿತು.</b> ತಟಸ್ಥ ನಕ್ಷೆ: ${gsum(S.plans.groups.neutral)}; ಗಡಿಗಳು ಚಿಕ್ಕದಾಗಿರುವಂತೆ ಆರಿಸಲಾಗಿದೆ. NDA ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು: ${gsum(S.others.nda.groups)}. INC ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು: ${gsum(S.others.inc.groups)}. ಯಾವ ಈಗಿನ ಕ್ಷೇತ್ರಗಳನ್ನು ಗುಂಪು ಮಾಡಲಾಗಿದೆ ಎಂದು ನೋಡಲು ಒಂದು ಕ್ಷೇತ್ರದ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.</p>`;
    const avg = k => lakh(TOTP / k);
    const sizes = `<p><b>ಕ್ಷೇತ್ರಗಳು ಎಷ್ಟು ದೊಡ್ಡವು.</b> ಕ್ಷೇತ್ರದ ಗಾತ್ರ 2011ರ ಜನಗಣತಿಯನ್ನು ಅನುಸರಿಸುತ್ತದೆ: ಕರ್ನಾಟಕದಲ್ಲಿ ${(TOTP / 1e7).toFixed(2)} ಕೋಟಿ ಜನರಿದ್ದರು. ಹಾಗಾಗಿ 336 ಕ್ಷೇತ್ರಗಳಾದರೆ ಸರಾಸರಿ ಕ್ಷೇತ್ರದಲ್ಲಿ ಸುಮಾರು ${avg(336)} ಜನರಿರುತ್ತಾರೆ (ಇಂದಿನ 224 ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ${avg(224)}; 42 ಲೋಕಸಭಾ ಕ್ಷೇತ್ರಗಳಾದರೆ ತಲಾ ${avg(42)}, 28 ಆದರೆ ${avg(28)}). ಪ್ರತಿ ಹೊಸ ವಿಧಾನಸಭಾ ಮತ್ತು ಲೋಕಸಭಾ ಕ್ಷೇತ್ರವೂ ಸರಾಸರಿಯ ±10% ಒಳಗಿದೆ. ಇಂದಿನ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ 2.05ರಿಂದ 6.07 ಲಕ್ಷ ಜನರಿದ್ದಾರೆ, ಹಾಗಾಗಿ ಹಲವನ್ನು ವಿಭಜಿಸಬೇಕಾಗುತ್ತದೆ. ಈ ಜನಗಣತಿ 15 ವರ್ಷ ಹಳೆಯದು. ಆ ನಂತರದ ಬೆಳವಣಿಗೆ ಎಲ್ಲೆಡೆ ಸಮನಾಗಿಲ್ಲ; ಅದು ಹೆಚ್ಚಾಗಿ ಬೆಂಗಳೂರಿನ ಹೊರವಲಯದಲ್ಲಿದೆ. ಹಾಗಾಗಿ ಇಂದಿನ ಅಂಕಿಗಳನ್ನು ಬಳಸುವ ಆಯೋಗವು ಬೇರೆ ರೀತಿ ಎಳೆಯಬಹುದು. ಈ ಪುಟದಲ್ಲಿ ಮೇಲಿರುವ, ಈಗಿನ ಇಡೀ ಕ್ಷೇತ್ರಗಳಿಂದ ಕಟ್ಟಿದ 28 ಮತ್ತು 42 ಕ್ಷೇತ್ರಗಳ ನಕ್ಷೆಗಳ ಗಾತ್ರ ಈಗಲೂ 2024ರ ಮತಗಳನ್ನು ಆಧರಿಸಿದೆ. ಪ್ರತಿ ಹೊಸ ಕ್ಷೇತ್ರದ ಅಂಕಿ ಕ್ಷೇತ್ರವಾರು ಪಟ್ಟಿಯಲ್ಲಿದೆ.</p>`;
    const parties = `<p class="small"><b>“NDA” ಮತ್ತು “INC” ಎಂದರೆ ಯಾರು.</b> NDA ಎಂದರೆ ಬಿಜೆಪಿ ಮತ್ತು ಜೆಡಿಎಸ್. INC ಎಂದರೆ ಕಾಂಗ್ರೆಸ್ ಮತ್ತು ಅದು ಬೆಂಬಲಿಸುವ ಮಿತ್ರಪಕ್ಷಗಳು: 2024ರಲ್ಲಿ ಕರ್ನಾಟಕದ ಎಲ್ಲ 28 ಲೋಕಸಭಾ ಕ್ಷೇತ್ರಗಳಲ್ಲೂ ಕಾಂಗ್ರೆಸ್ ತಾನೇ ಸ್ಪರ್ಧಿಸಿತು, ಆದರೆ 2023ರ ವಿಧಾನಸಭಾ ಚುನಾವಣೆಯಲ್ಲಿ ಮೇಲುಕೋಟೆಯಲ್ಲಿ ಮಿತ್ರಪಕ್ಷವಾದ ಸರ್ವೋದಯ ಕರ್ನಾಟಕ ಪಕ್ಷವನ್ನು ಬೆಂಬಲಿಸಿತು. 2024ರ ಮತಗಳಲ್ಲಿ ಸುಮಾರು 3% ಇತರ ಪಕ್ಷಗಳು ಮತ್ತು ಪಕ್ಷೇತರರಿಗೆ ಹೋಯಿತು. 2024ರಲ್ಲಿ ಇವರಲ್ಲಿ ಯಾರೂ ಒಂದೇ ಒಂದು ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರದಲ್ಲೂ ಮುನ್ನಡೆ ಪಡೆಯದ ಕಾರಣ ಅವರನ್ನು ಇಲ್ಲಿ ಬಿಡಲಾಗಿದೆ. ನಿಜವಾದ ವಿಧಾನಸಭಾ ಚುನಾವಣೆಯಲ್ಲಿ ಸಾಮಾನ್ಯವಾಗಿ ಕೆಲವು ಸ್ಥಾನಗಳು ಬೇರೆಯವರಿಗೆ ಹೋಗುತ್ತವೆ: 2023ರಲ್ಲಿ 224ರಲ್ಲಿ 4 ಸ್ಥಾನಗಳು ಪಕ್ಷೇತರರು ಮತ್ತು ಸಣ್ಣ ಪಕ್ಷಗಳಿಗೆ ಹೋದವು. ಹಾಗಾಗಿ ಈ ಪುಟ NDA ಅಥವಾ INCಗೆ ಎಣಿಸುವ ಕೆಲವು ಸ್ಥಾನಗಳು ವಾಸ್ತವದಲ್ಲಿ ಪಕ್ಷೇತರ ಅಥವಾ ಸ್ಥಳೀಯ ಪಕ್ಷಕ್ಕೆ ಹೋಗಬಹುದು. ವಿಧಾನಸಭಾ ಚುನಾವಣೆಗಳು ಇಷ್ಟು ದ್ವಿಪಕ್ಷೀಯವಲ್ಲ. 2023ರಲ್ಲಿ ಪಕ್ಷೇತರರು 4.1% ಮತ ಮತ್ತು 2 ಸ್ಥಾನ ಗೆದ್ದರು; ಕಲ್ಯಾಣ ರಾಜ್ಯ ಪ್ರಗತಿ ಪಕ್ಷ 1 (ನಂತರ ಅದು ಬಿಜೆಪಿಯಲ್ಲಿ ವಿಲೀನವಾಯಿತು), ಮತ್ತು ಕಾಂಗ್ರೆಸ್ ಬೆಂಬಲದೊಂದಿಗೆ ಸರ್ವೋದಯ ಕರ್ನಾಟಕ ಪಕ್ಷ 1 ಸ್ಥಾನ ಗೆದ್ದವು. ಸುಮಾರು 8% ಮತಗಳು ಮೂರು ದೊಡ್ಡ ಪಕ್ಷಗಳ ಹೊರಗೆ ಹೋದವು. 2023ರಲ್ಲಿ ಬಿಜೆಪಿ ಮತ್ತು ಜೆಡಿಎಸ್ ಪರಸ್ಪರ ವಿರುದ್ಧವೂ ಸ್ಪರ್ಧಿಸಿದ್ದವು; ಆ ವರ್ಷದ ಕೊನೆಯಲ್ಲಷ್ಟೇ ಮೈತ್ರಿ ಮಾಡಿಕೊಂಡವು. 336 ಕ್ಷೇತ್ರಗಳ ಫಲಿತಾಂಶಗಳು 2024ರಂತಹ ನೇರ ಸ್ಪರ್ಧೆಯನ್ನು ಊಹಿಸುತ್ತವೆ. ತ್ರಿಕೋನ ಸ್ಪರ್ಧೆ ಮತ್ತು ಪ್ರಬಲ ಸ್ಥಳೀಯ ಅಭ್ಯರ್ಥಿಗಳು ಕೆಲವು ಕ್ಷೇತ್ರಗಳ ಫಲಿತಾಂಶವನ್ನು ಬದಲಿಸಬಹುದು.</p>`;
    const gp = au.gp_clear != null
      ? `ಅದು ಕರ್ನಾಟಕದ ಸುಮಾರು ${fmtIN(au.gp_total)} ಗ್ರಾಮ ಪಂಚಾಯಿತಿಗಳಲ್ಲಿ ${au.gp_clear} (${pct(au.gp_clear / au.gp_total)}) ಮತ್ತು ${au.town_total} ಸಣ್ಣ ಪಟ್ಟಣಗಳಲ್ಲಿ ${au.town_clear} ಅನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ಒಡೆಯುತ್ತದೆ. ಇದು ಇಂದಿನ 224 ಕ್ಷೇತ್ರಗಳ ನಕ್ಷೆಯಷ್ಟೇ ಕಡಿಮೆ. ಇಂದಿನ ನಕ್ಷೆ ಸುಮಾರು 110 ಪಂಚಾಯಿತಿಗಳನ್ನು (2%) ಒಡೆಯುತ್ತದೆ, ಮತ್ತು ಹೊಸ ನಕ್ಷೆ ಅದರ ಗೆರೆಗಳನ್ನೇ ಪಡೆದಿದೆ. ಅಂದರೆ ಇಂದು ಕೂಡ ಪಂಚಾಯಿತಿಗಳಿಗೆ ಪೂರ್ಣ ರಕ್ಷಣೆ ಇಲ್ಲ.`
      : '';
    document.getElementById('s336Text').innerHTML = gtext + sizes + `<p><b>ಮೀಸಲು ಕ್ಷೇತ್ರಗಳು.</b> <em>ಊಹೆ:</em> ಮೀಸಲು ಕ್ಷೇತ್ರಗಳು 2011ರ ಜನಗಣತಿಯಲ್ಲಿ ಪ್ರತಿ ಗುಂಪಿನ ಪಾಲನ್ನು ಅನುಸರಿಸುತ್ತವೆ: 336ರಲ್ಲಿ ಎಸ್‌ಸಿಗೆ 58, ಎಸ್‌ಟಿಗೆ 23. ಮೊದಲು ಎಸ್‌ಟಿ ಜನಸಂಖ್ಯೆಯ ಪಾಲು ಅತಿ ಹೆಚ್ಚಿರುವ ಕ್ಷೇತ್ರಗಳನ್ನು ಎಸ್‌ಟಿಗೆ, ನಂತರ ಅದೇ ರೀತಿ ಎಸ್‌ಸಿ ಕ್ಷೇತ್ರಗಳನ್ನು ಆರಿಸಲಾಗಿದೆ. ನಿಜವಾದ ಆಯೋಗವು ಮೀಸಲು ಕ್ಷೇತ್ರಗಳು ರಾಜ್ಯದಾದ್ಯಂತ ಹರಡಿರುವುದನ್ನೂ ನೋಡುತ್ತದೆ. ಈ ನಿಯಮವು ಇಂದಿನ 15 ಎಸ್‌ಟಿ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ 14 ಅನ್ನು ಆರಿಸುತ್ತದೆ, ಆದರೆ ದತ್ತಾಂಶದಲ್ಲಿ ಗುರುತಿಸಿದ 30 ಎಸ್‌ಸಿ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ 13 ಮಾತ್ರ (ಅಧಿಕೃತ ಸಂಖ್ಯೆ 36). ಹಾಗಾಗಿ ಎಸ್‌ಸಿ ಆಯ್ಕೆ ಸೂಚಕ ಮಾತ್ರ. ಮತಗಳ ಮೇಲೆ ಯಾರು ಗೆಲ್ಲುತ್ತಾರೆ ಎಂಬುದನ್ನು ಮೀಸಲಾತಿ ಬದಲಿಸುವುದಿಲ್ಲ; ಯಾರು ಸ್ಪರ್ಧಿಸಬಹುದು ಎಂಬುದನ್ನು ಬದಲಿಸುತ್ತದೆ. ಪ್ರತಿ ನಕ್ಷೆಗೂ ತನ್ನದೇ ಮೀಸಲು ಕ್ಷೇತ್ರಗಳಿವೆ; ಅವುಗಳನ್ನು (ಎಸ್‌ಸಿ) ಅಥವಾ (ಎಸ್‌ಟಿ) ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ. ಕ್ಷೇತ್ರದ ಬಗೆಯ ಪ್ರಕಾರ NDA ಮುಂದಿರುವ ಕ್ಷೇತ್ರಗಳು:</p><div class="card" style="overflow-x:auto"><table class="tbl wide"><thead><tr><th>ನಕ್ಷೆ</th><th class="num">ಸಾಮಾನ್ಯ (255)</th><th class="num">ಎಸ್‌ಸಿ (58)</th><th class="num">ಎಸ್‌ಟಿ (23)</th></tr></thead><tbody><tr><td>ತಟಸ್ಥ</td><td class="num">255ರಲ್ಲಿ 178</td><td class="num">58ರಲ್ಲಿ 32</td><td class="num">23ರಲ್ಲಿ 5</td></tr><tr><td>NDA ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು</td><td class="num">255ರಲ್ಲಿ 211</td><td class="num">58ರಲ್ಲಿ 40</td><td class="num">23ರಲ್ಲಿ 7</td></tr><tr><td>INC ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು</td><td class="num">255ರಲ್ಲಿ 141</td><td class="num">58ರಲ್ಲಿ 25</td><td class="num">23ರಲ್ಲಿ 2</td></tr></tbody></table></div><p class="small">ವಾಲಿಸಿದ ಎರಡು ನಕ್ಷೆಗಳ ನಡುವಿನ 90 ಸ್ಥಾನಗಳ ಅಂತರದಲ್ಲಿ 70 ಸಾಮಾನ್ಯ ಕ್ಷೇತ್ರಗಳಿಂದ, 15 ಎಸ್‌ಸಿ ಕ್ಷೇತ್ರಗಳಿಂದ ಮತ್ತು 5 ಎಸ್‌ಟಿ ಕ್ಷೇತ್ರಗಳಿಂದ ಬಂದಿವೆ. ಮೀಸಲು ಕ್ಷೇತ್ರಗಳು ಒಟ್ಟು ಕ್ಷೇತ್ರಗಳ ಸುಮಾರು ಕಾಲು ಭಾಗ, ಅಂತರದಲ್ಲೂ ಕಾಲು ಭಾಗ. ಹಾಗಾಗಿ ವಾಲಿಕೆ ಬರುವುದು ಗಡಿಗಳಿಂದ, ಮೀಸಲಾತಿಯಿಂದಲ್ಲ.</p><p><b>ಈ ವಾಲಿಕೆ ಎಷ್ಟು ಅಸಾಮಾನ್ಯ?</b> ಅದೇ ವಿಧಾನ ಮತ್ತು ನಿಯಮಗಳೊಂದಿಗೆ, ಮತಗಳನ್ನು ನೋಡದೆ ಎಳೆದ 27 ತಟಸ್ಥ ನಕ್ಷೆಗಳು ಮತಗಟ್ಟೆ ಮತಗಳ ಪ್ರಕಾರ NDAಗೆ 336ರಲ್ಲಿ 213–221 ಸ್ಥಾನ (ಮಧ್ಯಾಂಕ 217) ಮತ್ತು 42 ಲೋಕಸಭಾ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ 26–30 ಕೊಡುತ್ತವೆ. ವಾಲಿಸಿದ ಪ್ರತಿ ನಕ್ಷೆಯೂ 7 ಪ್ರಯತ್ನಗಳಲ್ಲಿ ಅತ್ಯುತ್ತಮವಾದದ್ದು: NDA ಕಡೆಗೆ ವಾಲಿಸಿದ ನಕ್ಷೆ NDAಗೆ 258 ಕೊಡುತ್ತದೆ (ಅದರ ಪ್ರಯತ್ನಗಳು 255–258), INC ಕಡೆಗೆ ವಾಲಿಸಿದ ನಕ್ಷೆ NDAಗೆ 168 ಕೊಡುತ್ತದೆ (ಪ್ರಯತ್ನಗಳು 168–172). ಎರಡೂ ತಟಸ್ಥ ವ್ಯಾಪ್ತಿಯ ಹೊರಗಿವೆ; ವಾಲಿಸಿದ ನಕ್ಷೆಯ ಲಕ್ಷಣ ಅದೇ. ಇವು ಗರಿಷ್ಠ ಸಾಧ್ಯತೆಗಳು: ಕೆಳಗಿನ “ಎಚ್ಚರಿಕೆಯಿಂದ ಓದಿ” ನೋಡಿ.</p><p><b>2023ರ ಮತಗಳೊಂದಿಗೆ ಪರೀಕ್ಷೆ, ಮತ್ತು ಜೆಡಿಎಸ್ ಅನ್ನು ಹೇಗೆ ಪರಿಗಣಿಸಲಾಗಿದೆ.</b> 2024ರಲ್ಲಿ ಬಿಜೆಪಿ ಮತ್ತು ಜೆಡಿಎಸ್ ಮೈತ್ರಿಯಾಗಿ ಸ್ಪರ್ಧಿಸಿದವು, ಹಾಗಾಗಿ ಮೇಲಿನ ಪ್ರತಿ ನಕ್ಷೆಯಲ್ಲೂ “NDA” ಎಂದರೆ ಅವೆರಡರ ಮೊತ್ತ. 2023ರ ವಿಧಾನಸಭಾ ಚುನಾವಣೆಯಲ್ಲಿ ಅವು ಪ್ರತ್ಯೇಕವಾಗಿ ಸ್ಪರ್ಧಿಸಿದ್ದವು. 2024ರ ಮತಗಳ ಮೇಲೆ ಎಳೆದ ವಾಲಿಕೆ ಇನ್ನೊಂದು ಚುನಾವಣೆಯಲ್ಲೂ ಉಳಿಯುತ್ತದೆಯೇ ಎಂದು ಪರೀಕ್ಷಿಸಲು, ಅದೇ ನಕ್ಷೆಗಳನ್ನು ಕ್ಷೇತ್ರ ಮಟ್ಟದಲ್ಲಿ 2023ರ ಮತಗಳೊಂದಿಗೆ ಲೆಕ್ಕ ಹಾಕಲಾಗಿದೆ. ಜೆಡಿಎಸ್ ಮತದಾರರ ಒಂದು ಪಾಲು INCಗೆ ಹೋಗುತ್ತದೆ ಎಂದು ಊಹಿಸಲಾಗಿದೆ (0% = ಎಲ್ಲರೂ NDA ಜೊತೆ ಉಳಿಯುತ್ತಾರೆ, 100% = ಎಲ್ಲರೂ ಹೋಗುತ್ತಾರೆ). ಸುಮಾರು 35–40% ಎಂದಿಟ್ಟರೆ 2023ರ ನಿಜವಾದ ಫಲಿತಾಂಶ ಸಿಗುತ್ತದೆ; ಆಗ ಬಿಜೆಪಿ ಮತ್ತು ಜೆಡಿಎಸ್ ಒಟ್ಟಾಗಿ 224ರಲ್ಲಿ 85 ಸ್ಥಾನ ಗೆದ್ದಿದ್ದವು. 336ರಲ್ಲಿ NDA ಸ್ಥಾನಗಳು:</p><div class="card" style="overflow-x:auto"><table class="tbl wide"><thead><tr><th>INCಗೆ ಹೋಗುವ ಜೆಡಿಎಸ್ ಮತದಾರರು</th><th class="num">ತಟಸ್ಥ (ಪಂಚಾಯಿತಿ ಒಡೆಯದೆ)</th><th class="num">ತಟಸ್ಥ ವ್ಯಾಪ್ತಿ (5–95%)</th><th class="num">NDA ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು</th><th class="num">INC ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು</th></tr></thead><tbody><tr><td class="num">0%</td><td class="num">199</td><td class="num">196–202</td><td class="num">203</td><td class="num">203</td></tr><tr><td class="num">20%</td><td class="num">154</td><td class="num">152–158</td><td class="num">159</td><td class="num">158</td></tr><tr><td class="num">40%</td><td class="num">124</td><td class="num">123–128</td><td class="num">125</td><td class="num">129</td></tr><tr><td class="num">60%</td><td class="num">102</td><td class="num">96–101</td><td class="num">100</td><td class="num">100</td></tr><tr><td class="num">80%</td><td class="num">89</td><td class="num">87–93</td><td class="num">91</td><td class="num">90</td></tr><tr><td class="num">100%</td><td class="num">80</td><td class="num">77–81</td><td class="num">79</td><td class="num">79</td></tr></tbody></table></div><p class="small">40% ಆದಾಗ, NDA ಕಡೆಗೆ ವಾಲಿಸಿದ ನಕ್ಷೆ NDAಗೆ 125 ಮತ್ತು INC ಕಡೆಗೆ ವಾಲಿಸಿದ ನಕ್ಷೆ 129 ಸ್ಥಾನ ಕೊಡುತ್ತವೆ; ತಟಸ್ಥ ವ್ಯಾಪ್ತಿ 123–128. ಎರಡೂ ತಟಸ್ಥ ವ್ಯಾಪ್ತಿಯೊಳಗೆ, ಅಥವಾ ಅದರಿಂದ 1 ಸ್ಥಾನದೊಳಗೆ ಇವೆ. 2024ರ ಮತಗಳ ಮೇಲಿನ 90 ಸ್ಥಾನಗಳ ಅಂತರ 2023ರ ಮತಗಳ ಮೇಲೆ ಸುಮಾರು 4ಕ್ಕೆ ಕುಗ್ಗುತ್ತದೆ. ಅಂದರೆ ಒಂದು ಚುನಾವಣೆಯ ಮೇಲೆ ಎಳೆದ ವಾಲಿಕೆ ಇನ್ನೊಂದಕ್ಕೆ ಹಾಗೆಯೇ ಮುಂದುವರಿಯುವುದಿಲ್ಲ.</p>` + parties + `
      <p><b>ವಿಧಾನಸಭೆ.</b> 2024ರ ಅದೇ ಮತಗಳೊಂದಿಗೆ, 336 ಕ್ಷೇತ್ರಗಳ ತಟಸ್ಥ ನಕ್ಷೆಯು NDAಗೆ ${n.ac.nN} ಮತ್ತು INCಗೆ ${n.ac.nI} ಸ್ಥಾನ ಕೊಡುತ್ತದೆ. NDAಗಾಗಿ ಎಳೆದರೆ NDAಗೆ ${d.ac.nN} (${d.ac.nN - n.ac.nN >= 0 ? '+' : ''}${d.ac.nN - n.ac.nN}). INCಗಾಗಿ ಎಳೆದರೆ INCಗೆ ${c.ac.nI} (${c.ac.nI - n.ac.nI >= 0 ? '+' : ''}${c.ac.nI - n.ac.nI}). ವಾಲಿಸಿದ ಎರಡು ನಕ್ಷೆಗಳ ನಡುವಿನ ವ್ಯತ್ಯಾಸ ${d.ac.nN - c.ac.nN} ವಿಧಾನಸಭಾ ಸ್ಥಾನಗಳು, ಅಂದರೆ ಸದನದ ${pct((d.ac.nN - c.ac.nN) / 336, 0)}. ಇದು ಗರಿಷ್ಠ ಸಾಧ್ಯತೆ: ಕೆಳಗಿನ “ಎಚ್ಚರಿಕೆಯಿಂದ ಓದಿ” ನೋಡಿ.</p>
      <p><b>ಅದರ ಮೇಲೆ ಕಟ್ಟಿದ ಲೋಕಸಭೆ.</b> ಪ್ರತಿ ಲೋಕಸಭಾ ಕ್ಷೇತ್ರವೂ 8 ಇಡೀ ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳನ್ನು ಹೊಂದಿರಬೇಕಾದ್ದರಿಂದ, ವಿಧಾನಸಭಾ ನಕ್ಷೆ ಎಳೆಯುವವರೇ ಲೋಕಸಭಾ ನಕ್ಷೆಯನ್ನೂ ರೂಪಿಸುತ್ತಾರೆ. 42 ಲೋಕಸಭಾ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ NDA ಕಡೆಗೆ ವಾಲಿಸಿದ ನಕ್ಷೆ NDAಗೆ ${d.pc.nN}, INC ಕಡೆಗೆ ವಾಲಿಸಿದ ನಕ್ಷೆ INCಗೆ ${c.pc.nI} ಸ್ಥಾನ ಕೊಡುತ್ತದೆ. ಇಂದಿನ 224 ಕ್ಷೇತ್ರಗಳಿಂದ ಕಟ್ಟಿದಾಗ ಸಿಗಬಹುದಾದ ಗರಿಷ್ಠ ಸ್ಥಾನ NDAಗೆ ${pcN}, INCಗೆ ${pcI}. ${d.pc.nN >= pcN - 1 || c.pc.nI >= pcI - 1 ? 'ಅಂದರೆ ಹೊಸ ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರಗಳನ್ನು ಜಿಲ್ಲೆಯೊಳಗಿನ ನೆರೆಯ ಕ್ಷೇತ್ರಗಳಿಂದ ಮಾತ್ರ ಮಾಡಬಹುದಾದಾಗಲೂ, ಲೋಕಸಭೆಯ ವಾಲಿಕೆ ನಿರ್ಬಂಧವಿಲ್ಲದ ಮರುರಚನೆಯ ಗರಿಷ್ಠವನ್ನೇ ಸುಮಾರಾಗಿ ತಲುಪುತ್ತದೆ.' : 'ಇಲ್ಲಿ ನೆರೆಯ ಕ್ಷೇತ್ರಗಳ ನಿಯಮವು ಲೋಕಸಭೆಯ ವಾಲಿಕೆಯನ್ನು ನಿರ್ಬಂಧವಿಲ್ಲದ ಗರಿಷ್ಠಕ್ಕಿಂತ ಕೆಳಗೆ ಹಿಡಿದಿಡುತ್ತದೆ.'}</p>
      <p class="small"><b>ಎಚ್ಚರಿಕೆಯಿಂದ ಓದಿ.</b> ಮತಗಟ್ಟೆ ಗಡಿಗಳು ನಿಜವಾದವು; ಕರ್ನಾಟಕ ರಾಜ್ಯ ದೂರ ಸಂವೇದಿ ಅನ್ವಯಿಕ ಕೇಂದ್ರದ ದತ್ತಾಂಶ, ಮುಕ್ತವಾಗಿ ಸಂಗ್ರಹಿಸಿದ ಪ್ರತಿಯಿಂದ (2022). ಮತಗಳು 2024ರ ಲೋಕಸಭಾ ಮತಗಟ್ಟೆ ಫಲಿತಾಂಶಗಳು (ಫಾರ್ಮ್ 20). 2024ರ ಮತಗಟ್ಟೆ ಪಟ್ಟಿಯನ್ನು ಓದಿ ಹೊಂದಿಸಲು ಸಾಧ್ಯವಾದಲ್ಲಿ ಕಟ್ಟಡದ ಹೆಸರಿನಿಂದ (224ರಲ್ಲಿ 53 ಕ್ಷೇತ್ರಗಳು; ಒಟ್ಟು ಮತಗಳ ಸುಮಾರು ಐದನೇ ಒಂದು ಭಾಗ ನಿಖರವಾಗಿ ಹೊಂದುತ್ತದೆ), ಉಳಿದೆಡೆ ಮತಗಟ್ಟೆ ಸಂಖ್ಯೆಯಿಂದ ಅವುಗಳನ್ನು ಆ ಗಡಿಗಳ ಮೇಲೆ ಇರಿಸಲಾಗಿದೆ. ಹಲವು ಕಡೆ ಸಂಖ್ಯೆಗಳು ಬದಲಾಗಿವೆ, ಹಾಗಾಗಿ ಉಳಿದೆಡೆಯ ಜೋಡಣೆ ಅನಿಶ್ಚಿತ. ವಾಲಿಸಿದ ನಕ್ಷೆಗಳನ್ನು ಅದೇ ಜೋಡಣೆಯ ಮೇಲೆ ಎಳೆಯಲಾಗಿದೆ, ಆದ್ದರಿಂದ ಅವುಗಳ ಸ್ಥಾನಗಳ ಸಂಖ್ಯೆ ಗರಿಷ್ಠ ಸಾಧ್ಯತೆ. ಸಂಖ್ಯೆಯಿಂದ ಜೋಡಿಸಿದ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ಮೂರು ಮತಗಟ್ಟೆ ಸಂಖ್ಯೆಗಳಷ್ಟು ತಪ್ಪಾಗಿದ್ದರೆ, NDA ಕಡೆಗೆ ವಾಲಿಸಿದ ನಕ್ಷೆ ಸುಮಾರು 237 ಸ್ಥಾನಗಳಿಗೆ ಇಳಿಯುತ್ತದೆ ಮತ್ತು INC ಕಡೆಗೆ ವಾಲಿಸಿದ ನಕ್ಷೆಯಲ್ಲಿ NDA ಸ್ಥಾನ ಸುಮಾರು 191ಕ್ಕೆ ಏರುತ್ತದೆ (ಅಂತರ 90ರ ಬದಲು ಸುಮಾರು 40–47). ಜನಗಣತಿಯ ಜನಸಂಖ್ಯೆಯನ್ನು ಹಳ್ಳಿ, ಪಟ್ಟಣ ಮತ್ತು ವಾರ್ಡ್‌ಗಳ ಮೂಲಕ ಮತಗಟ್ಟೆಗಳಿಗೆ ಹಂಚಲಾಗಿದೆ; ಅದು ಅಂದಾಜು, ಮತ್ತು 2011ರ ಅಂಕಿಗಳು ಹಳೆಯವು. ವಿಧಾನಸಭಾ ಚುನಾವಣೆಯ ಬದಲಿಗೆ 2024ರ ಲೋಕಸಭಾ ಮತಗಳನ್ನು ಬಳಸಲಾಗಿದೆ.</p>
      <p class="small"><b>ಪಂಚಾಯಿತಿಗಳು ಮತ್ತು ಪಟ್ಟಣಗಳು.</b> ತಟಸ್ಥ ನಕ್ಷೆಯನ್ನು ಇಡೀ ಗ್ರಾಮ ಪಂಚಾಯಿತಿಗಳು, ಇಡೀ ಸಣ್ಣ ಪಟ್ಟಣಗಳು ಮತ್ತು ದೊಡ್ಡ ಪಟ್ಟಣ ಹಾಗೂ ನಗರಗಳಲ್ಲಿ ಇಡೀ ವಾರ್ಡ್‌ಗಳಿಂದ ಕಟ್ಟಲಾಗಿದೆ. ಕ್ಷೇತ್ರಗಳನ್ನು ಸರಾಸರಿಯ ±10% ಒಳಗಿಡಲು ಕೆಲವು ಬಹಳ ದೊಡ್ಡ ವಾರ್ಡ್ ಮತ್ತು ಪಟ್ಟಣಗಳನ್ನು ತುಂಡು ಮಾಡಲಾಗಿದೆ. ${gp} ವಾಲಿಸಿದ ಎರಡು ನಕ್ಷೆಗಳನ್ನು ಸಣ್ಣ ಮತಗಟ್ಟೆ ಗುಂಪುಗಳಿಂದ ಕಟ್ಟಲಾಗಿದೆ. ಅವು ಸುಮಾರು 560 (INC ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು) ಮತ್ತು 530 (NDA ಕಡೆಗೆ ವಾಲಿಸಿದ್ದು) ಪಂಚಾಯಿತಿಗಳನ್ನು, ಅಂದರೆ ಸುಮಾರು 9–10%, ಹಾಗೂ 66–74 ಸಣ್ಣ ಪಟ್ಟಣಗಳನ್ನು ಒಡೆಯುತ್ತವೆ. ಆ ಸ್ವಾತಂತ್ರ್ಯವೂ ಕೈಚಳಕದ ಒಂದು ಭಾಗ. ವಾಲಿಸಿದ ನಕ್ಷೆಗಳ ರೀತಿಯಲ್ಲೇ ಎಳೆದ ತಟಸ್ಥ ನಕ್ಷೆಯೂ ಬಹುತೇಕ ಅದೇ ಫಲಿತಾಂಶ ಕೊಡುತ್ತದೆ (NDA ${o.nN}, INC ${o.nI}), ಆದರೆ ಸುಮಾರು 530 ಪಂಚಾಯಿತಿಗಳನ್ನು ಒಡೆಯುತ್ತದೆ. ಹಾಗಾಗಿ ಪಂಚಾಯಿತಿಗಳನ್ನು ಒಡೆಯದಿರುವುದರಿಂದ ತಟಸ್ಥ ಫಲಿತಾಂಶ ಬದಲಾಗುವುದಿಲ್ಲ. (ಒಂದು ಪಂಚಾಯಿತಿಯ ಕನಿಷ್ಠ ಹತ್ತನೇ ಒಂದು ಭಾಗ ಮತಗಟ್ಟೆಗಳು ಇನ್ನೊಂದು ಕ್ಷೇತ್ರದಲ್ಲಿದ್ದರೆ ಅದನ್ನು ಒಡೆದದ್ದು ಎಂದು ಎಣಿಸಲಾಗಿದೆ.) ಪಂಚಾಯಿತಿ ಒಡೆಯುವುದು ನಿಜವಾಗಿಯೂ ನಡೆದಿದೆ: ಅಸ್ಸಾಂನ 2023ರ ಮರುರಚನೆಯ ನಂತರ, ಬರ್ಪೇಟಾ ಜಿಲ್ಲೆಯ ಹತ್ತು ಹಳ್ಳಿಗಳ ಬಾಘ್‌ಬರ್ ಗ್ರಾಮ ಪಂಚಾಯಿತಿಯು ಮೂರು ವಿಧಾನಸಭಾ ಮತ್ತು ಎರಡು ಲೋಕಸಭಾ ಕ್ಷೇತ್ರಗಳಲ್ಲಿ ಹಂಚಿಹೋಗಿದೆ ಎಂದು ಸಂಸತ್ತಿನಲ್ಲಿ ಉಲ್ಲೇಖಿಸಲಾಯಿತು.</p>`;

    // the tilted maps use another (booth-group) geometry: load it the first time one of them is shown
    segToggle('s336Scen', 'lb', async v => {
      if (v !== 'lb') {
        try { await loadMain(); }
        catch (e) { box.insertAdjacentHTML('beforeend', '<p class="small">ಈ ನಕ್ಷೆಯನ್ನು ಲೋಡ್ ಮಾಡಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲು ಪುಟವನ್ನು ರೀಲೋಡ್ ಮಾಡಿ.</p>'); document.querySelector('#s336Scen button[data-f="lb"]').click(); return; }
      }
      scen = v; render();
    });
    segToggle('s336Lvl', 'ac', v => { lvl = v; render(); });
  }
  document.getElementById('editBtn').addEventListener('click', () => editing ? stopEdit() : startEdit());
  document.getElementById('resetBtn').addEventListener('click', () => { plans.custom = plans.neutral.slice(); B.selSeat = null; render(B); updateAll(); msg('ತಟಸ್ಥ ನಕ್ಷೆಗೆ ಮರಳಿದೆ. ಲೋಕಸಭಾ ಕ್ಷೇತ್ರವನ್ನು ಆರಿಸಲು ಒಂದು ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರದ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.'); });
})();
