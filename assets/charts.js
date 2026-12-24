/* StoreRuler charts (0.62, redrawn October 2026): small, dependency-free SVG and HTML charts for the home and report dashboards.
   Every chart has a text alternative (aria-label or a list), its colours come from premium.css (--ss-s0..5 through the
   ss-chart-s* classes), and no chart invents a number: it draws what it is given. Value axes step on round numbers with
   the top just above the highest value; lines are smoothed without overshooting; hover shows the exact figures.
   Usage: StoreSuitCharts.line({labels,series:[{label,values}],format,height}) etc. */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const t = (s, ...v) => (window.StoreSuitT ? window.StoreSuitT(s, ...v) : v.reduce((a, x) => a.replace('%s', x), s));
  const svg = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); kids.flat().forEach(k => { if (k !== null && k !== undefined) n.append(k instanceof Node ? k : document.createTextNode(String(k))); }); return n; };
  const html = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v === null || v === undefined) continue; if (k === 'class') n.className = v; else if (k === 'style') n.setAttribute('style', v); else n.setAttribute(k, String(v)); } kids.flat().forEach(k => { if (k !== null && k !== undefined) n.append(k instanceof Node ? k : document.createTextNode(String(k))); }); return n; };
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const r2 = v => Math.round(v * 100) / 100;
  // Numbers follow the merchant's StoreRuler language (read on first use: the language settings may load after this file).
  let compactFormat = null;
  const compact = { format: v => (compactFormat ||= new Intl.NumberFormat((window.StoreSuitI18n?.locale || document.documentElement.lang || 'en-US').replace('_', '-'), { notation: 'compact', maximumFractionDigits: 1 })).format(v) };
  // Percentages follow the language as well: "%57" and "%4,4" in Turkish, "4,4 %" in German, "57%" in English (the badges
  // printed "4.4%" next to amounts written with a decimal comma).
  const percentFormats = {};
  const percent = (value, digits = 0, least = digits) => (percentFormats[digits + ':' + least] ||= new Intl.NumberFormat((window.StoreSuitI18n?.locale || document.documentElement.lang || 'en-US').replace('_', '-'), { style: 'percent', minimumFractionDigits: least, maximumFractionDigits: digits })).format(num(value) / 100);
  const narrowScreen = () => Boolean(window.matchMedia && window.matchMedia('(max-width: 600px)').matches);
  let uid = 0;

  // A round step for about `count` intervals: 1, 2, 2.5 or 5 times a power of ten.
  const niceStep = raw => { if (!(raw > 0)) return 1; const p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
  /**
   * The value axis of a line or column chart: gridlines on round steps and the top just above the highest value (550 →
   * 0, 200, 400, 600 rather than an empty half up to 1,000). A negative side (returns) is measured in half steps, so a
   * small return takes little room and its label never sits on top of the zero label.
   */
  function axis(values, count = 4) {
    const high = Math.max(0, ...values), low = Math.min(0, ...values);
    if (!high && !low) return { top: 1, bottom: 0, ticks: [0], grid: [0, .25, .5, .75, 1], empty: true };
    const step = niceStep((high - low) / count), half = step / 2;
    const top = high > 0 ? Math.ceil(high / step - 1e-9) * step : 0, bottom = low < 0 ? Math.ceil(-low / half - 1e-9) * half : 0;
    const ticks = [];
    for (let i = 0; i * step <= top + 1e-9; i++) ticks.push(r2(i * step));
    for (let i = 1; i * step < bottom - 1e-9; i++) ticks.push(-r2(i * step));
    if (bottom) ticks.push(-r2(bottom));
    return { top, bottom, ticks, grid: ticks, empty: false };
  }
  const tickText = v => (v < 0 ? '−' : '') + compact.format(Math.abs(v));
  // Room for the value labels on the left: the longest label at 11 px plus a gap.
  const gutter = ax => Math.max(30, Math.ceil(Math.max(...ax.ticks.map(v => tickText(v).length)) * 6.6) + 14);
  // Every n-th slot label, so the labels never run into each other.
  const labelStep = (labels, room) => Math.max(1, Math.ceil((Math.max(1, ...labels.map(l => String(l ?? '').length)) * 6.4 + 14) / Math.max(1, room)));
  function drawAxis(root, ax, y, L, W, R) {
    ax.grid.forEach(v => root.append(svg('line', { class: 'ss-chart-grid', x1: L, x2: W - R, y1: r2(y(v)), y2: r2(y(v)) })));
    ax.ticks.forEach(v => root.append(svg('text', { class: 'ss-chart-axis', x: L - 10, y: r2(y(v) + 4), 'text-anchor': 'end' }, tickText(v))));
  }
  // A vertical gradient in the series colour: full at the tip of a bar or the line, lighter towards the base.
  function gradient(defs, id, tone, from, to, down = false) {
    if (!defs.querySelector('#' + id)) defs.append(svg('linearGradient', { id, x1: 0, y1: down ? 1 : 0, x2: 0, y2: down ? 0 : 1 },
      svg('stop', { offset: '0%', style: `stop-color:var(--ss-s${tone});stop-opacity:${from}` }),
      svg('stop', { offset: '100%', style: `stop-color:var(--ss-s${tone});stop-opacity:${to}` })));
    return `url(#${id})`;
  }
  // A smooth line through the points that never overshoots them (monotone cubic), so a curve does not dip below zero.
  function curve(pts) {
    if (!pts.length) return '';
    if (pts.length < 3) return 'M' + pts.map(p => `${r2(p[0])},${r2(p[1])}`).join('L');
    const n = pts.length, dx = [], s = [], m = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0] || 1e-9; s[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
    m[0] = s[0]; m[n - 1] = s[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = s[i - 1] * s[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / s[i - 1] + (dx[i] + 2 * dx[i - 1]) / s[i]);
    let d = `M${r2(pts[0][0])},${r2(pts[0][1])}`;
    for (let i = 0; i < n - 1; i++) { const h = dx[i] / 3; d += `C${r2(pts[i][0] + h)},${r2(pts[i][1] + m[i] * h)} ${r2(pts[i + 1][0] - h)},${r2(pts[i + 1][1] - m[i + 1] * h)} ${r2(pts[i + 1][0])},${r2(pts[i + 1][1])}`; }
    return d;
  }
  // The hover card: a title and one row per series (colour key, name, value), kept inside the chart's box.
  function tipShow(tip, title, rows) {
    tip.replaceChildren(html('strong', {}, title ?? ''), ...rows.map(row => html('span', { class: 'ss-chart-tip-row' }, html('i', { class: 'ss-chart-key ss-chart-s' + row.tone }), html('span', {}, row.label), html('b', {}, row.value))));
    tip.hidden = false;
  }
  function tipPlace(tip, rect, px, py) {
    const w = tip.offsetWidth || 160, h = tip.offsetHeight || 56;
    let top = py * rect.height - h - 12; if (top < -8) top = py * rect.height + 14;
    tip.style.left = Math.round(Math.min(Math.max(0, rect.width - w), Math.max(0, px * rect.width - w / 2))) + 'px';
    tip.style.top = Math.round(top) + 'px';
  }
  const emptyNote = (x, y) => svg('text', { class: 'ss-chart-empty-note', x: r2(x), y: r2(y), 'text-anchor': 'middle' }, t('No records yet.'));

  /** A line (area) chart over labelled points: one or two series, a hover guide with the values, compact axis numbers. */
  function line({ labels = [], series = [], format = v => String(v), height = 240, label = '' } = {}) {
    // On a phone the chart is drawn for its narrow width, so the axis text stays readable instead of shrinking with it.
    const narrow = narrowScreen(), id = 'ss-ch-' + (++uid);
    const n = Math.max(1, labels.length), ax = axis(series.flatMap(s => s.values.map(num)));
    const W = narrow ? 360 : 760, H = narrow ? Math.round(height * 0.8) : height, L = gutter(ax), R = narrow ? 12 : 16, T = 16, B = 32;
    const span = ax.top + ax.bottom, x = i => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = v => T + (ax.top - num(v)) / span * (H - T - B), zero = y(0);
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ss-chart ss-chart-line', role: 'img', 'aria-label': label || series.map(s => s.label).join(', '), preserveAspectRatio: 'none' });
    const defs = svg('defs'); root.append(defs);
    drawAxis(root, ax, y, L, W, R);
    const step = labelStep(labels, (W - L - R) / Math.max(1, n - 1));
    labels.forEach((lab, i) => { if ((i % step === 0 && n - 1 - i >= step) || i === n - 1) root.append(svg('text', { class: 'ss-chart-axis', x: r2(x(i)), y: H - 10, 'text-anchor': n === 1 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }, lab)); });
    if (ax.empty) root.append(emptyNote((L + W - R) / 2, (T + zero) / 2));
    series.forEach((s, k) => {
      const tone = s.tone ?? k, pts = s.values.map((v, i) => [x(i), y(v)]);
      if (pts.length < 2) return;
      const d = curve(pts);
      if (k === 0) root.append(svg('path', { class: 'ss-chart-area', d: `${d}L${r2(pts[pts.length - 1][0])},${r2(zero)}L${r2(pts[0][0])},${r2(zero)}Z`, style: `fill:${gradient(defs, id + '-a' + tone, tone, .24, 0)}` }));
      root.append(svg('path', { class: 'ss-chart-stroke ss-chart-s' + tone, d }));
    });
    // The latest point of the first series is marked, so the eye lands on "now".
    const first = series[0];
    if (first && first.values.length) { const i = first.values.length - 1, tone = first.tone ?? 0; root.append(svg('circle', { class: 'ss-chart-halo ss-chart-s' + tone, cx: r2(x(i)), cy: r2(y(first.values[i])), r: 7 }), svg('circle', { class: 'ss-chart-end ss-chart-s' + tone, cx: r2(x(i)), cy: r2(y(first.values[i])), r: 3.5 })); }
    const guide = svg('line', { class: 'ss-chart-guide', x1: 0, x2: 0, y1: T, y2: H - B, visibility: 'hidden' }); root.append(guide);
    const dots = series.map((s, k) => { const d = svg('circle', { class: 'ss-chart-dot ss-chart-s' + (s.tone ?? k), r: 4.5, cx: 0, cy: 0, visibility: 'hidden' }); root.append(d); return d; });
    const box = html('div', { class: 'ss-chart-box' }, root), tip = html('div', { class: 'ss-chart-tip', role: 'status', hidden: 'hidden' }); box.append(tip);
    let active = -1;
    const show = i => {
      if (i === active) return; active = i;
      guide.setAttribute('x1', x(i)); guide.setAttribute('x2', x(i)); guide.setAttribute('visibility', 'visible');
      series.forEach((s, k) => { dots[k].setAttribute('cx', x(i)); dots[k].setAttribute('cy', y(s.values[i])); dots[k].setAttribute('visibility', 'visible'); });
      tipShow(tip, labels[i], series.map((s, k) => ({ tone: s.tone ?? k, label: s.label, value: format(num(s.values[i]), s) })));
      tipPlace(tip, root.getBoundingClientRect(), x(i) / W, Math.min(...series.map(s => y(s.values[i]))) / H);
    };
    root.addEventListener('mousemove', e => { const r = root.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width * W; show(Math.max(0, Math.min(n - 1, Math.round((px - L) / Math.max(1, (W - L - R) / Math.max(1, n - 1)))))); });
    root.addEventListener('mouseleave', () => { active = -1; guide.setAttribute('visibility', 'hidden'); dots.forEach(d => d.setAttribute('visibility', 'hidden')); tip.hidden = true; });
    return box;
  }

  /** Horizontal bars with the value at the end: a readable ranking (top products, channels, payment methods). */
  function bars({ items = [], format = v => String(v), label = '', empty = t('No records yet.') } = {}) {
    if (!items.length) return html('p', { class: 'ss-chart-empty' }, empty);
    const max = Math.max(1, ...items.map(i => num(i.value)));
    return html('ol', { class: 'ss-chart-bars', 'aria-label': label || null }, items.map((it, k) => html('li', { style: `--i:${k}` },
      html('span', { class: 'ss-chart-bar-label', title: it.label }, it.label),
      html('span', { class: 'ss-chart-bar-track' }, html('span', { class: 'ss-chart-bar ss-chart-s' + (it.tone ?? (k % 6)), style: `width:${Math.max(2, num(it.value) / max * 100).toFixed(1)}%` })),
      html('span', { class: 'ss-chart-bar-value' }, format(num(it.value), it)))));
  }

  /** A donut of shares with its legend; the centre carries a total or a headline figure, and a hovered share. */
  function donut({ items = [], format = v => String(v), center = null, label = '', size = 168 } = {}) {
    const total = items.reduce((a, i) => a + Math.max(0, num(i.value)), 0);
    const wrap = html('div', { class: 'ss-chart-donut' });
    const R = 62, C = 2 * Math.PI * R, parts = items.filter(i => num(i.value) > 0).length, gap = parts > 1 ? 2.4 : 0; let offset = 0;
    const root = svg('svg', { viewBox: '0 0 160 160', width: size, height: size, role: 'img', 'aria-label': label || items.map(i => `${i.label} ${format(num(i.value), i)}`).join(', ') });
    root.append(svg('circle', { class: 'ss-chart-donut-bg', cx: 80, cy: 80, r: R, fill: 'none' }));
    const segs = items.map((it, k) => {
      const value = Math.max(0, num(it.value)); if (!total || !value) return null;
      const part = value / total * C, seg = svg('circle', { class: 'ss-chart-donut-seg ss-chart-s' + (it.tone ?? (k % 6)), cx: 80, cy: 80, r: R, fill: 'none', 'stroke-dasharray': `${r2(Math.max(0.01, part - gap))} ${r2(C)}`, 'stroke-dashoffset': r2(-offset), transform: 'rotate(-90 80 80)' });
      offset += part; root.append(seg); return seg;
    });
    const fit = text => (text.length > 12 ? 12 : text.length > 9 ? 14 : text.length > 6 ? 16 : 17); // A long amount stays inside the ring.
    let valueText = null, labelText = null;
    if (center) {
      const centre = String(center.value);
      valueText = svg('text', { class: 'ss-chart-donut-value', x: 80, y: 80, 'text-anchor': 'middle', style: `font-size:${fit(centre)}px` }, centre);
      labelText = svg('text', { class: 'ss-chart-donut-label', x: 80, y: 100, 'text-anchor': 'middle' }, center.label);
      root.append(valueText, labelText);
    }
    const rows = items.map((it, k) => html('li', {}, html('i', { class: 'ss-chart-key ss-chart-s' + (it.tone ?? (k % 6)) }), html('span', {}, it.label), html('strong', {}, format(num(it.value), it)), total > 0 ? html('small', {}, percent(Math.round(Math.max(0, num(it.value)) / total * 100))) : null));
    // Pointing at a share or its legend row lifts it and shows its amount in the centre; leaving restores the headline.
    const focus = k => {
      wrap.classList.add('is-hovering'); segs[k]?.classList.add('is-active'); rows[k].classList.add('is-active');
      if (valueText && segs[k]) { const v = format(Math.max(0, num(items[k].value)), items[k]); valueText.textContent = v; valueText.setAttribute('style', `font-size:${fit(v)}px`); labelText.textContent = String(items[k].label ?? '').slice(0, 22); }
    };
    const blur = () => {
      wrap.classList.remove('is-hovering'); segs.forEach(s => s?.classList.remove('is-active')); rows.forEach(r => r.classList.remove('is-active'));
      if (valueText) { const centre = String(center.value); valueText.textContent = centre; valueText.setAttribute('style', `font-size:${fit(centre)}px`); labelText.textContent = center.label; }
    };
    items.forEach((it, k) => { [segs[k], rows[k]].forEach(node => { if (!node) return; node.addEventListener('mouseenter', () => focus(k)); node.addEventListener('mouseleave', blur); }); });
    wrap.append(root, html('ul', { class: 'ss-chart-legend' }, rows));
    return wrap;
  }

  /** A tiny trend line for a figure card, with a soft fill under it. */
  function spark(values = [], { tone = 0 } = {}) {
    const W = 120, H = 34, list = values.length ? values : [0, 0], n = Math.max(2, list.length), max = Math.max(1e-9, ...list.map(num)), min = Math.min(0, ...list.map(num)), id = 'ss-sp-' + (++uid);
    const x = i => i * W / (n - 1), y = v => H - 3 - (num(v) - min) / Math.max(1e-9, max - min) * (H - 6);
    const pts = (list.length > 1 ? list : [list[0], list[0]]).map((v, i) => [x(i), y(v)]), d = curve(pts), defs = svg('defs');
    return svg('svg', { class: 'ss-spark', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, defs,
      svg('path', { class: 'ss-spark-area', d: `${d}L${W},${H}L0,${H}Z`, style: `fill:${gradient(defs, id, tone, .2, 0)}` }),
      svg('path', { class: 'ss-chart-stroke ss-chart-s' + tone, d }));
  }

  /** The change against the previous period as a small badge: +12% (up), −4% (down), or nothing to compare. */
  function delta(current, previous, { goodWhenUp = true } = {}) {
    const c = num(current), p = num(previous);
    // Nothing to compare: a dash with its reason, never t('New') (the order stage "New"; persona fixes REP-3).
    if (!p) return html('span', { class: 'ss-delta', 'data-dir': 'none', ...(c ? { title: t('No earlier figure to compare'), 'aria-label': t('No earlier figure to compare') } : {}) }, '—');
    const pct = (c - p) / Math.abs(p) * 100, dir = Math.abs(pct) < 0.5 ? 'flat' : pct > 0 ? 'up' : 'down';
    const good = dir === 'flat' ? 'flat' : ((dir === 'up') === goodWhenUp ? 'good' : 'bad');
    return html('span', { class: 'ss-delta', 'data-dir': dir, 'data-tone': good, title: t('Compared with the previous period') }, (dir === 'up' ? '▲ ' : dir === 'down' ? '▼ ' : '') + percent(Math.abs(pct), Math.abs(pct) < 10 ? 1 : 0));
  }

  /**
   * Columns over labelled slots that are all drawn, empty ones too: a positive value rises from the zero line and a
   * negative one hangs below it (sales up, returns down), so a slow hour or day is visible as a gap. A rising and a
   * hanging series share the slot's lane, so each column stands over its label; series of the same sign stand side by
   * side. The hover tip lists every series of the slot. Usage: columns({labels, series:[{label, values, tone}], format,
   * height, label}).
   */
  function columns({ labels = [], series = [], format = v => String(v), height = 240, label = '' } = {}) {
    const narrow = narrowScreen(), id = 'ss-ch-' + (++uid);
    const n = Math.max(1, labels.length), ax = axis(series.flatMap(s => s.values.map(num)));
    const W = narrow ? 360 : 760, H = narrow ? Math.round(height * 0.9) : height, L = gutter(ax), R = narrow ? 6 : 8, T = 16, B = 32;
    const span = ax.top + ax.bottom, y = v => T + (ax.top - num(v)) / span * (H - T - B), zero = y(0), slot = (W - L - R) / n;
    const signs = series.map(s => ({ up: s.values.some(v => num(v) > 0), down: s.values.some(v => num(v) < 0) })), mixed = signs.some(s => s.up && s.down);
    const lane = [], ups = [], downs = [];
    series.forEach((s, k) => { lane[k] = mixed ? k : signs[k].down ? downs.push(k) - 1 : ups.push(k) - 1; });
    const m = Math.max(1, mixed ? series.length : Math.max(ups.length, downs.length)), gap = m > 1 ? 3 : 0;
    const bw = Math.max(3, Math.min(narrow ? 18 : 36, (slot * 0.62 - gap * (m - 1)) / m)), group = bw * m + gap * (m - 1);
    const x = (i, k) => L + i * slot + (slot - group) / 2 + lane[k] * (bw + gap);
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ss-chart ss-chart-columns', role: 'img', 'aria-label': label || series.map(s => s.label).join(', ') });
    const defs = svg('defs'); root.append(defs);
    drawAxis(root, ax, y, L, W, R);
    const band = svg('rect', { class: 'ss-chart-hover', x: 0, y: T - 6, width: r2(slot), height: H - T - B + 12, rx: 8, visibility: 'hidden' }); root.append(band);
    // A column with a rounded tip and a square foot on the zero line; a value too small to see keeps a 2 px sliver.
    const shape = (x0, w, tip) => { const h = Math.abs(tip - zero), rr = Math.min(4, w / 2, h), dir = tip < zero ? 1 : -1;
      return `M${r2(x0)},${r2(zero)}V${r2(tip + dir * rr)}Q${r2(x0)},${r2(tip)} ${r2(x0 + rr)},${r2(tip)}H${r2(x0 + w - rr)}Q${r2(x0 + w)},${r2(tip)} ${r2(x0 + w)},${r2(tip + dir * rr)}V${r2(zero)}Z`; };
    const cols = labels.map(() => []), tips = labels.map(() => zero);
    series.forEach((s, k) => s.values.forEach((v, i) => {
      const value = num(v); if (!value || i >= n) return;
      const tone = s.tone ?? k, down = value < 0, tip = down ? Math.max(zero + 2, y(value)) : Math.min(zero - 2, y(value));
      const col = svg('path', { class: 'ss-chart-col ss-chart-s' + tone + (down ? ' is-down' : ''), d: shape(x(i, k), bw, tip), style: `fill:${gradient(defs, `${id}-c${tone}${down ? 'd' : ''}`, tone, 1, .72, down)}` });
      root.append(col); cols[i]?.push(col); tips[i] = Math.min(tips[i] ?? zero, tip);
    }));
    root.append(svg('line', { class: 'ss-chart-zero', x1: L, x2: W - R, y1: r2(zero), y2: r2(zero) }));
    const step = labelStep(labels, slot);
    labels.forEach((lab, i) => { if (i % step === 0) root.append(svg('text', { class: 'ss-chart-axis', x: r2(L + i * slot + slot / 2), y: H - 10, 'text-anchor': 'middle' }, lab)); });
    if (ax.empty) root.append(emptyNote((L + W - R) / 2, (T + zero) / 2));
    const box = html('div', { class: 'ss-chart-box' }, root), tip = html('div', { class: 'ss-chart-tip', role: 'status', hidden: 'hidden' }); box.append(tip);
    let active = -1;
    const clear = () => { if (active >= 0) cols[active]?.forEach(c => c.classList.remove('is-active')); active = -1; root.classList.remove('is-hovering'); band.setAttribute('visibility', 'hidden'); tip.hidden = true; };
    root.addEventListener('mousemove', e => {
      const r = root.getBoundingClientRect(), i = Math.floor(((e.clientX - r.left) / r.width * W - L) / slot);
      if (i < 0 || i >= n) { clear(); return; }
      if (i === active) return;
      clear(); active = i;
      band.setAttribute('x', r2(L + i * slot)); band.setAttribute('visibility', 'visible');
      root.classList.add('is-hovering'); cols[i]?.forEach(c => c.classList.add('is-active'));
      tipShow(tip, labels[i], series.map((s, k) => ({ tone: s.tone ?? k, label: s.label, value: format(num(s.values[i]), s) })));
      tipPlace(tip, r, (L + (i + .5) * slot) / W, (tips[i] ?? zero) / H);
    });
    root.addEventListener('mouseleave', clear);
    return box;
  }

  /** One bar of 100 % split into shares, under the total, with a legend of each part's amount and share (a payment mix). */
  function stack({ items = [], format = v => String(v), label = '', empty = t('No records yet.') } = {}) {
    const parts = items.map((it, k) => ({ ...it, tone: it.tone ?? (k % 6), value: Math.max(0, num(it.value)) })).filter(it => it.value > 0);
    const total = parts.reduce((a, it) => a + it.value, 0);
    if (!total) return html('p', { class: 'ss-chart-empty' }, empty);
    const share = v => percent(Math.round(v / total * 100));
    return html('div', { class: 'ss-chart-stack' },
      html('div', { class: 'ss-chart-stack-total' }, html('span', {}, t('Total')), html('strong', {}, format(total, { label: t('Total'), value: total }))),
      html('div', { class: 'ss-chart-stack-bar', role: 'img', 'aria-label': (label ? label + ': ' : '') + parts.map(it => `${it.label} ${share(it.value)}`).join(', ') },
        parts.map(it => html('span', { class: 'ss-chart-stack-seg ss-chart-s' + it.tone, style: `width:${(it.value / total * 100).toFixed(2)}%`, title: `${it.label}: ${format(it.value, it)} (${share(it.value)})` }))),
      html('ul', { class: 'ss-chart-legend ss-chart-stack-legend' }, parts.map(it => html('li', {}, html('i', { class: 'ss-chart-key ss-chart-s' + it.tone }), html('span', {}, it.label), html('strong', {}, format(it.value, it)), html('small', {}, share(it.value))))));
  }

  window.StoreSuitCharts = { line, bars, donut, spark, delta, columns, stack, percent };
})();
