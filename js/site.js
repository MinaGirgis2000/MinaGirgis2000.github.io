// Temperature monitor: the same rules as TempMonitor.ino, driven by sliders.
(() => {
  const root = document.getElementById('sensors');
  const section = document.getElementById('temperature-monitor');
  const box = root.querySelector('.sliders');
  const status = root.querySelector('.status');
  const unplug = document.getElementById('unplug');
  const LIMIT = 60, BLINK = 500, UNPLUGGED = 2, MIN = 20, MAX = 90;
  const start = [31, 34, 29, 38, 57, 33, 36, 30];

  const cols = start.map((t, i) => {
    const col = document.createElement('div');
    col.className = 'sensor-col';
    col.innerHTML = `<input type="range" name="sensor-${i + 1}" min="${MIN}" max="${MAX}" value="${t}" aria-label="Sensor ${i + 1} temperature"><output aria-live="off"></output><span class="num" aria-hidden="true">${i + 1}</span>`;
    box.append(col);
    // Touch screens drag only the handle, so a tap on the track also sets the value.
    col.addEventListener('click', e => {
      const input = col.firstElementChild, r = input.getBoundingClientRect(), half = 16;
      const share = (r.bottom - half - e.clientY) / (r.height - 2 * half);
      if (e.target === input || input.disabled || e.clientY < r.top || e.clientY > r.bottom) return;
      input.value = Math.round(MIN + Math.min(1, Math.max(0, share)) * (MAX - MIN));
      update();
    });
    return col;
  });
  const line = document.createElement('div');
  line.className = 'limit';
  line.setAttribute('aria-hidden', 'true');
  line.innerHTML = '<span>60 °C</span>';
  box.append(line);

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let timer = 0;
  const alarm = on => {
    if (on && !timer) {
      section.classList.add('hot');
      timer = setInterval(() => { if (!calm.matches) section.classList.toggle('hot'); }, BLINK);
    } else if (!on && timer) {
      clearInterval(timer);
      timer = 0;
      section.classList.remove('hot');
    }
  };

  const update = () => {
    let hottest = -1, max = NaN, valid = 0;
    cols.forEach((col, i) => {
      const input = col.querySelector('input'), out = col.querySelector('output');
      const off = unplug.checked && i === UNPLUGGED, t = +input.value;
      input.disabled = off;
      input.setAttribute('aria-valuetext', off ? 'no reading' : `${t} degrees Celsius`);
      col.classList.toggle('off', off);
      col.classList.toggle('over', !off && t > LIMIT);
      col.style.setProperty('--v', off ? 0 : (t - MIN) / (MAX - MIN) * 100);
      out.textContent = off ? 'n/a' : `${t}°`;
      if (off) return;
      valid++;
      if (hottest < 0 || t > max) { max = t; hottest = i; }
    });
    const hot = max > LIMIT;
    alarm(hot);
    let text = `Hottest: sensor ${hottest + 1} at ${max} °C. ${hot ? 'Warning light on.' : 'Warning light off.'}`;
    if (valid < cols.length) text += hot ? ` Only ${valid} of 8 sensors are reading.` : ` Only ${valid} of 8 sensors are reading, so a dark light doesn’t mean every sensor is cool.`;
    if (status.textContent !== text) status.textContent = text;
  };
  root.addEventListener('input', update);
  update();
})();

// Truss bridge: geometry in bays of 0.127 m from the Ftool model.
// Forces in newtons, average of two runs. Negative is tension, positive is compression.
(() => {
  const predicted = [[-12.2, -9.9, -7.4, -4.9, -2.4], [0, 0, -14.5, 0, 0], [2, 3.5, 4.9, -6, -3.8], [-1.9, -3.7, -5.5, -6.6, 5.4]];
  const measured = [[-7.3, -6.81, -3.07, -1.115, -2.105], [0.04, 0.16, -13.04, -0.62, 0.105], [1.965, 3.655, 3.9, -3.695, -3.66], [-1.745, -3.24, -4.13, -4.67, 4.79]];
  const sensors = [[[1, 0], [2, 0]], [[3, 1], [3, 0]], [[3, 1], [4, 0]], [[4, 0], [5, 1]]];
  const root = document.querySelector('.bridge'), svg = root.querySelector('svg'), list = root.querySelector('.readings');
  const U = 160, X0 = 30, Y0 = 254, QUIET = 0.7;
  const at = ([x, y]) => [X0 + x * U, Y0 - y * U];
  const draw = (tag, attrs, parent = svg) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    return parent.appendChild(node);
  };
  const beam = (a, b, cls) => {
    const [x1, y1] = at(a), [x2, y2] = at(b);
    return draw('line', { x1, y1, x2, y2, class: cls });
  };

  const members = [[[0, 0], [6, 0]], [[1, 1], [5, 1]], [[1.5, 1.5], [4.5, 1.5]], [[0, 0], [1.5, 1.5]], [[6, 0], [4.5, 1.5]], [[1, 1], [2, 0]], [[2, 0], [3, 1]], [[3, 1], [4, 0]], [[4, 0], [5, 1]]];
  for (let i = 1; i < 6; i++) members.push([[i, 0], [i, 1]]);
  for (let k = 0; k < 7; k++) members.push([[1.5 + k / 2, 1], [1.5 + k / 2, 1.5]]);
  for (let k = 2; k < 5; k++) members.push([[k, 1], [k - 0.5, 1.5]], [[k, 1], [k + 0.5, 1.5]]);
  members.forEach(([a, b]) => beam(a, b, 'member'));
  const live = sensors.map(([a, b]) => beam(a, b, 'member sensor'));

  for (let i = 0; i < 7; i++) draw('circle', { cx: at([i, 0])[0], cy: Y0, r: 7, class: 'pin' });
  for (let i = 0; i < 9; i++) draw('circle', { cx: at([1 + i / 2, 1])[0], cy: at([0, 1])[1], r: i % 2 ? 5 : 7, class: 'pin' });
  for (let i = 0; i < 7; i++) draw('circle', { cx: at([1.5 + i / 2, 0])[0], cy: at([0, 1.5])[1], r: 5, class: 'pin' });

  for (let i = 1; i < 6; i++) {
    const label = draw('text', { x: at([i, 0])[0] - 12, y: Y0 + 36, class: 'jlabel' });
    label.innerHTML = `<tspan class="jword">Joint </tspan>${i}`;
  }

  const weight = draw('g', { class: 'weight' });
  draw('line', { x1: 0, y1: 8, x2: 0, y2: 48, class: 'rod' }, weight);
  draw('rect', { x: -46, y: 48, width: 92, height: 50, rx: 5, class: 'block' }, weight);
  draw('text', { x: 0, y: 73, class: 'blocktext' }, weight).textContent = '15 N';

  sensors.forEach(([a, b], i) => {
    const [x1, y1] = at(a), [x2, y2] = at(b), x = (x1 + x2) / 2, y = (y1 + y2) / 2;
    draw('circle', { cx: x, cy: y, r: 21, class: 'tag' });
    draw('text', { x, y, class: 'tagtext' }).textContent = `S${i + 1}`;
  });

  const radios = [...root.querySelectorAll('input[name=joint]')];
  radios.forEach((radio, i) => {
    const [x, y] = at([i + 1, 0]);
    draw('rect', { x: x - 60, y: y - 26, width: 120, height: 130, class: 'hit' })
      .addEventListener('click', () => { radio.checked = true; show(i); });
    radio.addEventListener('change', () => show(i));
  });

  const rows = sensors.map((_, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<h4>Sensor ${i + 1}</h4><p class="big"></p><p class="gauge" aria-hidden="true"><i></i><b></b></p><p class="kind"></p><p class="want"></p>`;
    return list.appendChild(li);
  });
  function show(n) {
    weight.style.transform = `translate(${at([n + 1, 0])[0]}px,${Y0}px)`;
    rows.forEach((row, i) => {
      const p = predicted[i][n], m = measured[i][n], quiet = Math.abs(m) < QUIET && Math.abs(p) < QUIET;
      const kind = quiet ? 'none' : m < 0 ? 'pull' : 'push';
      row.dataset.kind = live[i].dataset.kind = kind;
      live[i].style.strokeWidth = 9 + Math.abs(m) * 0.8;
      row.querySelector('.kind').textContent = { none: 'Almost no force', pull: 'Being pulled (tension)', push: 'Being pushed (compression)' }[kind];
      row.querySelector('.big').innerHTML = `${Math.abs(m).toFixed(1)}<small> N</small>`;
      row.querySelector('.want').textContent = `Measured. The model predicted ${Math.abs(p).toFixed(1)} N.`;
      row.querySelector('.gauge i').style.transform = `scaleX(${Math.abs(m) / 15})`;
      row.querySelector('.gauge b').style.transform = `translateX(${Math.abs(p) / 15 * 100}%)`;
    });
  }
  show(Math.max(0, radios.findIndex(r => r.checked)));
})();

// The two mobiles: what hangs where, for the space there is.
(() => {
  const main = document.querySelector('main');
  const hero = document.getElementById('hero-mobile'), last = document.getElementById('last-mobile');
  const pen = document.createElement('canvas').getContext('2d');
  const piece = (id, wire, mid, more) => ({ id, wire, mid, ...more });
  const arm = (wire, ends, more) => ({ wire, sag: .00016, ...more, ends });
  const css = name => parseFloat(getComputedStyle(name).paddingLeft);

  // Letters of a word as pieces, with the middle of each measured from the word's left edge.
  const word = (key, text, size, gap, wires) => {
    pen.font = `${size}px "Dela Gothic One"`;
    let x = 0;
    const out = [...text].map((c, i) => {
      const w = pen.measureText(c).width, mid = x + w / 2;
      x += w + gap;
      return [mid, piece(key + i, wires[i], size * .37, { turn: .12, damp: 2.6, reach: size * ({ M: .5, N: .3 }[c] || .1) })];
    });
    out.width = x - gap;
    return out;
  };
  // The size that makes a word fill a width.
  const fill = (text, width, gap) => {
    pen.font = '100px "Dela Gothic One"';
    const w = [...text].reduce((sum, c) => sum + pen.measureText(c).width, 0);
    return (width - gap * (text.length - 1)) / w * 100;
  };

  const wide = (W, H) => {
    const edge = css(document.querySelector('.wall')), k = Math.min(W / 1440, H / 860, (W - 2 * edge) / 1300), pad = edge / k;
    const L = pad, R = W / k - pad, more = R - L - 1312, tall = H / k - 860;
    const big = 196, small = 128;
    hero.style.setProperty('--big', big);
    hero.style.setProperty('--small', small);
    const mina = word('l', 'MINA', big, 10, [30, 34, 34, 30]), girgis = word('g', 'GIRGIS', small, 6, [22, 24, 26, 26, 24, 22]);
    const x = L + 536 + more * .2, tight = k < .95, gx = L + girgis.width / 2 + 6, rx = R - 262 - more * .12, lx = rx + 8, tail = tight ? -138 : -130;
    hero.classList.toggle('tight', tight);
    const low = arm(278 + tall * .35, [
      [-322, piece('p-truss', 34, 52)],
      [tight ? -230 : -244, piece('p-shop', 232 + tall * .2, 65)],
      [tight ? -58 : -62, piece('p-board', 30, 120)],
      [tight ? 154 : 150, arm(28, [[tight ? -74 : -68, piece('p-play', 26, 58, { reach: 29 })], [tight ? 82 : 74, piece('p-hook', 44, 31)]], { sag: .0006 })]
    ]);
    return {
      k, x, end: (lx + tail) * k,
      tail: () => { const p = low.node.at(tail, low.sag * tail * tail); return [p[0], p[1], lx + tail]; },
      tree: arm(78, [
        ...mina.map(([d, p]) => [L + d - x, p]),
        [gx - x, arm(206, girgis.map(([d, p]) => [L + d - gx, p]), { still: .3 })],
        [rx - x, arm(38, [[-182, piece('p-face', 28, 118, { turn: .2 })], [8, low], [182, piece('p-train', 24, 102, { turn: .35 })]], { sag: .0002 })]
      ], { stiff: 20, still: .25, sag: .00009 })
    };
  };

  const stacked = (W, H) => {
    const k = Math.min(W / 390, H / 636), U = W / k, pad = Math.max(20, (U - 390) / 2 + 20), room = U - 2 * pad;
    const big = fill('MINA', room - 30, 5), small = fill('GIRGIS', room - 66, 3);
    hero.style.setProperty('--big', big);
    hero.style.setProperty('--small', small);
    const mina = word('l', 'MINA', big, 5, [12, 14, 14, 12]), girgis = word('g', 'GIRGIS', small, 3, [10, 11, 12, 12, 11, 10]);
    const links = document.querySelectorAll('.top a'), gap = (links[1].getBoundingClientRect().right + links[2].getBoundingClientRect().left) / 2 / k;
    const c = U / 2, x = gap, y1 = 66, y2 = y1 + 20 + big * .73 + 22, y3 = y2 + 16 + small * .73 + 22, y4 = y3 + 182;
    // The wire to the lowest arm drops between the portrait and the bridge
    const end = U - Math.max(9 / k, pad / 2 - 2), m = pad + 123.5;
    const low = arm(y4 - y3, [
      [pad + 32 - m, piece('p-board', 14, 59)],
      [pad + 122 - m, piece('p-play', 26, 30, { reach: 15 })],
      [pad + 210 - m, piece('p-shop', 18, 32)],
      [pad + 302 - m, piece('p-hook', 22, 18)],
      [end - m, null]
    ], { sag: .00018 });
    return {
      k, x, end: end * k,
      tail: () => { const p = low.node.at(end - m, low.sag * (end - m) ** 2); return [p[0], p[1], end]; },
      tree: arm(y1, [
        ...mina.map(([d, p]) => [c - mina.width / 2 + d - x, p]),
        [c - x, arm(y2 - y1, [
          ...girgis.map(([d, p]) => [d - girgis.width / 2, p]),
          [0, arm(y3 - y2, [
            [pad + 62 - c, piece('p-face', 14, 58, { turn: .2 })],
            [pad + 196 - c, piece('p-truss', 34, 20)],
            [m - c, low],
            [pad + 318 - c, piece('p-train', 14, 51, { turn: .35 })]
          ], { sag: .0003 })]
        ], { still: .4, sag: .0002 })]
      ], { stiff: 20, still: .25, sag: .0001 })
    };
  };

  let drop = null;
  const ending = (W, H) => {
    const phone = W < 760, k = phone ? Math.min(W / 390, 1.6) : Math.min(1.1, W / 1300), U = W / k, x = (drop ?? W / 2) / k;
    const c = U / 2;
    if (phone) {
      return { k, x, tree: arm(54, [
        [c - 78 - x, arm(34, [[-34, piece('e-truss', 16, 20)], [-72, piece('e-shop', 92, 30)], [-14, piece('e-play', 186, 28, { reach: 15 })], [52, piece('e-train', 84, 50)]], { sag: .0004 })],
        [c + 22 - x, piece('e-face', 226, 42, { turn: .2 })],
        [c + 110 - x, piece('e-slot', 62, 90, { damp: 1.8 })]
      ], { stiff: 22, sag: .0002 }) };
    }
    return { k, x, tree: arm(96, [
      [c - 290 - x, arm(46, [
        [-160, piece('e-truss', 30, 44)],
        [-186, piece('e-shop', 184, 52)],
        [18, piece('e-play', 146, 50, { reach: 26 })],
        [208, piece('e-train', 40, 84)]
      ], { sag: .0003 })],
      [c + 96 - x, piece('e-face', 74, 84, { turn: .2 })],
      [c + 390 - x, piece('e-slot', 60, 130, { damp: 1.8 })]
    ], { stiff: 16, sag: .00012 }) };
  };

  const upright = matchMedia('(max-width:860px),(max-aspect-ratio:21/20)');
  document.fonts.load('100px "Dela Gothic One"', 'MINAGRS').then(() => {
    const top = new Mobile(hero, (W, H) => {
      hero.classList.toggle('stack', upright.matches);
      return top_plan(W, H);
    });
    const end = new Mobile(last, ending);
    const rig = hangPage(main, () => plan, x => { if (Math.abs(x - (drop ?? -99)) > 1) { drop = x; end.fit(false, true); } });
    top.onfit = rig;

    // One hook is open, so the last mobile leans until something hangs there.
    const slot = document.getElementById('e-slot');
    const settle = () => {
      const on = slot.getAttribute('aria-pressed') === 'true';
      slot.shade.classList.toggle('on', on);
      end.lean(on ? 0 : -.075);
    };
    slot.addEventListener('click', e => {
      if (e.defaultPrevented) return;
      slot.setAttribute('aria-pressed', slot.getAttribute('aria-pressed') !== 'true');
      settle();
    });
    settle();
  });
  let plan;
  const top_plan = (W, H) => (plan = (upright.matches ? stacked : wide)(W, H));
})();

// One wire down the whole page. Each [data-rig] block gets an arm; its [data-hang]
// pieces hang from it, and the wire drops on through the clearest gap to the next.
function hangPage(main, start, onEnd) {
  const svg = main.querySelector('.rig'), wall = main.querySelector('.wall'), hero = document.getElementById('hero-mobile');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // Each leaf hangs from 0,0; l, r and h say how far it reaches
  const shapes = [
    { d: 'M0 0C30-4 74 14 84 40C52 58-8 46-34 22C-28 6-12 0 0 0Z', l: 34, r: 84, h: 52 },
    { d: 'M0 0C28 10 42 50 14 92C-24 78-36 28 0 0Z', l: 24, r: 32, h: 92 },
    { d: 'M0 0C-32-4-80 16-88 44C-52 62 10 46 36 20C28 6 12 0 0 0Z', l: 88, r: 36, h: 56 }
  ];
  const solid = 'h2,h3,h4,p,figure,dl,pre,summary,fieldset,.sliders,.unplug,.panel,.versions,.btn';
  let hung = [];

  const spot = el => {
    let x = 0, y = 0;
    for (let n = el; n && n !== main; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return { l: x, t: y, r: x + el.offsetWidth, b: y + el.offsetHeight };
  };

  // A heading hangs by the first and last letter of its top line
  const ends = el => {
    el.style.setProperty('--t', '0rad');
    const text = [...el.childNodes].find(n => n.nodeType === 3), box = el.getBoundingClientRect(), size = parseFloat(getComputedStyle(el).fontSize);
    const letters = [...text.data].map((c, i) => {
      const r = document.createRange();
      r.setStart(text, i); r.setEnd(text, i + 1);
      return { c, ...r.getBoundingClientRect().toJSON() };
    }).filter(l => l.width && l.c.trim());
    const line = letters.filter(l => Math.abs(l.top - letters[0].top) < size / 3), both = [line[0], line.at(-1)];
    return { at: both.map(l => (l.left + l.width / 2 - box.left) / box.width), more: both.map(l => size * (/[A-Zbdfhklt]/.test(l.c) ? .27 : .43)) };
  };

  const build = () => {
    const W = main.clientWidth, H = main.clientHeight, slack = W < 760 ? 13 : 22;
    const blocks = [...wall.querySelectorAll('[data-rig]')].flatMap(el => {
      const items = [...el.querySelectorAll('[data-hang]')].filter(i => i.closest('[data-rig]') === el).map(i => ({ el: i, kind: i.dataset.hang, ...spot(i) })).sort((a, b) => a.t - b.t);
      // Pieces stacked in one column each get an arm of their own
      const groups = [];
      for (const i of items) {
        const g = groups.at(-1);
        if (g && i.t < g[0].b) g.push(i); else groups.push([i]);
      }
      return groups.map((items, n) => ({ el: n ? null : el, items, y: items[0].t - el.dataset.rig }));
    });
    const things = [...wall.querySelectorAll(solid)].filter(e => !e.closest('.deck')).map(spot).filter(b => b.r > b.l);
    const beads = [...wall.querySelectorAll('.logo')].map(spot);
    const off = W < 760 ? 4 : 14;
    let dim = '', ink = '', x = start().end, from = hero.offsetHeight + hero.offsetTop - 2;
    const line = (d, cls) => { dim += `<path class="${cls}" d="${d}"/>`; ink += `<path class="${cls}" d="${d}"/>`; };
    const old = new Map(hung.map(h => [h.key, h]));
    hung = [];
    const remember = (key, el, len, light) => hung.push({ t: 0, v: 0, ...(old.get(key) || {}), key, el, len, light, dir: hung.length % 2 ? 1 : -1 });

    blocks.forEach((b, n) => {
      const until = n + 1 < blocks.length ? blocks[n + 1].y : wall.offsetTop + wall.offsetHeight;
      const bead = beads.find(o => o.t > b.y && o.t < until);
      const between = things.filter(o => o.b > b.y && o.t < until);
      let next = null, best = Infinity;
      if (bead) next = (bead.l + bead.r) / 2;
      else for (let c = 8; c <= W - 8; c += 2) {
        if (between.some(o => c > o.l - slack && c < o.r + slack)) continue;
        const side = (c > W / 2) === !!(n % 2) ? 0 : W * .06;
        const cost = Math.abs(c - W / 2) + side;
        if (cost < best) { best = cost; next = c; }
      }
      next ??= W - 9;

      const anchors = b.items.flatMap(i => {
        const w = i.r - i.l;
        i.more = [0, 0];
        if (i.kind === '2') Object.assign(i, ends(i.el));
        else if (i.kind === 'truss') { i.at = [270 / 1020, 750 / 1020]; i.more = [w * 14 / 1020, w * 14 / 1020]; }
        else { i.at = [+i.kind || .5]; if (i.kind) i.more = [w * .03]; }
        return i.at.map(f => i.l + w * f);
      });
      // A leaf takes the shape, spot and size that keep it clear of every wire, the words
      // below and the other leaves. With no room it is left out, so no arm ends in thin air.
      const leaves = [], posts = [next, ...anchors];
      (b.el?.dataset.leaves || '').split(' ').filter(Boolean).forEach((s, i) => {
        const [f, color] = s.split(':'), most = W < 760 ? .7 : 1.15, drop = 16 + i * 8;
        let leaf = null, top = .4;
        for (const move of [0, -30, 30, -60, 60, -90, 90]) for (const j of [0, 1, 2]) {
          const shape = shapes[(n + i + j) % 3];
          const at = Math.max(shape.l * most + 6, Math.min(W - shape.r * most - off - 6, W / 2 + f * W + move));
          const under = things.filter(o => o.t > b.y && o.l < at + shape.r * most + off + 8 && o.r > at - shape.l * most - 8).map(o => o.t);
          const fall = off * 1.7 + 8 + Math.min(24, .00012 * (at - x) ** 2);
          let size = Math.min(most, (Math.min(...under, until) - b.y - drop - fall) / shape.h);
          for (const p of posts) size = Math.min(size, p < at ? (at - p - 8) / shape.l : (p - at - 8) / shape.r);
          for (const o of leaves) size = Math.min(size, o.x < at ? (at - o.x - o.shape.r * o.size - 10) / shape.l : (o.x - o.shape.l * o.size - at - 10) / shape.r);
          // Only a clearly bigger leaf is worth moving for
          if (size > top) { leaf = { x: at, shape, size, color, drop, i }; top = size * 1.15; }
        }
        if (leaf) leaves.push(leaf);
      });
      const xs = [x, next, ...anchors, ...leaves.map(l => l.x)], lo = Math.min(...xs), hi = Math.max(...xs);
      const bend = Math.min(.00012, 24 / Math.max(1, x - lo, hi - x) ** 2), Y = c => b.y + bend * (c - x) ** 2;
      if (n) line(`M${x} ${from}V${b.y}`, 'thin');
      else {
        ink += `<path class="thin" d="M${x} ${from}V${b.y}"/>`;
        // Its shadow picks up where the first mobile's shadow stops
        dim += `<path class="thin" d="M${x + 30 * start().k - off} ${from - off * 1.7}L${x} ${b.y}"/>`;
      }
      line(`M${lo} ${Y(lo)}Q${(lo + hi) / 2} ${2 * Y((lo + hi) / 2) - (Y(lo) + Y(hi)) / 2} ${hi} ${Y(hi)}`, 'arm');

      b.items.forEach((item, i) => {
        item.el.querySelectorAll(':scope>.wire').forEach(w => w.remove());
        const w = item.r - item.l;
        const lens = item.at.map(f => item.t - Y(item.l + w * f));
        item.at.forEach((f, j) => {
          const wire = document.createElement('span');
          wire.className = 'wire';
          wire.style.cssText = `left:${f * 100}%;height:${lens[j] + item.more[j]}px;bottom:auto;top:${-lens[j]}px`;
          item.el.append(wire);
        });
        item.el.style.setProperty('--wire', `${Math.min(...lens)}px`);
        remember(`${n}.${i}`, item.el, lens[0] + (item.b - item.t) / 2, { 2: .35, truss: .2 }[item.kind] || .6);
      });

      leaves.forEach(l => {
        const y = Y(l.x), { drop, size } = l, key = `${n}.leaf${l.i}`;
        const body = cls => `<g data-leaf="${key}" data-x="${l.x}" data-y="${y}"><path class="thin" d="M${l.x} ${y}v${drop}"/><path class="leaf ${cls}" transform="translate(${l.x} ${y + drop}) scale(${size})" d="${l.shape.d}"/></g>`;
        dim += body('');
        ink += body(l.color);
        remember(key, null, drop + 40 * size, 2.2);
      });
      from = Y(next);
      x = next;
    });
    line(`M${x} ${from}V${H}`, 'thin');
    svg.innerHTML = `<g class="dim" transform="translate(${off} ${off * 1.7})">${dim}</g><g class="ink">${ink}</g>`;
    hung.forEach(h => { if (!h.el) h.leaves = [...svg.querySelectorAll(`[data-leaf="${h.key}"]`)]; });
    hung.forEach(show);
    onEnd(x);
  };

  const show = h => {
    if (h.el) h.el.style.setProperty('--t', `${h.t.toFixed(5)}rad`);
    else h.leaves.forEach(g => g.setAttribute('transform', `rotate(${(h.t * 57.3).toFixed(3)} ${g.dataset.x} ${g.dataset.y})`));
  };

  // Plates and headings sway when you scroll past or brush them, then settle.
  let running = false, before = 0;
  const tick = now => {
    const dt = Math.min(.032, (now - before) / 1000);
    before = now;
    let busy = false;
    for (const h of hung) {
      if (Math.abs(h.t) < .0002 && Math.abs(h.v) < .0004) { if (h.t) { h.t = h.v = 0; show(h); } continue; }
      h.v += (-(1500 / h.len) * h.t * 1.6 - 1.5 * h.v) * dt;
      const most = .09 * h.light + .012;
      h.t = Math.max(-most, Math.min(most, h.t + h.v * dt));
      show(h);
      busy = true;
    }
    if (busy) requestAnimationFrame(tick); else running = false;
  };
  const go = () => { if (!running) { running = true; before = performance.now(); requestAnimationFrame(tick); } };
  const near = h => { const r = (h.el || h.leaves[0]).getBoundingClientRect(); return r.bottom > -100 && r.top < innerHeight + 100; };
  let sy = scrollY;
  addEventListener('scroll', () => {
    const d = Math.max(-70, Math.min(70, scrollY - sy));
    sy = scrollY;
    if (calm.matches || Math.abs(d) < 2) return;
    for (const h of hung) if (near(h)) h.v += d * .0011 * h.light * h.dir;
    go();
  }, { passive: true });
  main.addEventListener('pointermove', e => {
    if (calm.matches || !e.movementX) return;
    const el = e.target.closest?.('[data-hang]'), h = el && hung.find(q => q.el === el);
    if (h) { h.v -= Math.max(-30, Math.min(30, e.movementX)) * .0035 * h.light; go(); }
  });

  build();
  let wait;
  new ResizeObserver(() => { cancelAnimationFrame(wait); wait = requestAnimationFrame(build); }).observe(wall);
  document.fonts.ready.then(build);
  return build;
}

// The finance tracker's slides. The strip scrolls by itself; the arrows only step it.
(() => {
  const deck = document.querySelector('.deck');
  if (!deck) return;
  const track = deck.querySelector('.track'), count = deck.querySelector('.count'), all = track.children.length;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const back = deck.querySelector('.back'), next = deck.querySelector('.next');
  let at = 0, wait;
  const show = n => {
    if (n !== at) { at = n; count.textContent = `${at + 1} of ${all}`; }
    // No arrow where there's nowhere to go; keyboard focus moves to the slides instead of vanishing with it
    for (const [arrow, off] of [[back, at === 0], [next, at === all - 1]]) {
      if (off && document.activeElement === arrow) track.focus({ preventScroll: true });
      arrow.disabled = off;
    }
  };
  const step = by => {
    clearTimeout(wait);
    show(Math.min(Math.max(at + by, 0), all - 1));
    track.scrollTo({ left: at * track.clientWidth, behavior: calm.matches ? 'auto' : 'smooth' });
  };
  back.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  show(0);
  track.addEventListener('keydown', e => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (by) { e.preventDefault(); step(by); }
  });
  // After a swipe, count the slide it settled on
  track.addEventListener('scroll', () => {
    clearTimeout(wait);
    wait = setTimeout(() => show(Math.round(track.scrollLeft / track.clientWidth)), 140);
  }, { passive: true });
  new ResizeObserver(() => track.scrollTo({ left: at * track.clientWidth, behavior: 'auto' })).observe(track);
})();
