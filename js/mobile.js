// A hanging mobile. Arms balance on wires, pieces swing below them, and
// everything settles back to rest. Used for the first screen and the last one.
//
// A layout is a tree. An arm is { wire, ends: [[dx, child], ...] } and a piece
// is { id, wire, mid, reach }. dx is the distance from the arm's own wire; mid is the
// distance from a piece's hook to its middle; reach is how far the wire runs on
// behind the piece to the metal it is tied to.
window.Mobile = class {
  constructor(root, layout) {
    this.root = root;
    this.layout = layout;
    this.canvas = root.querySelector('canvas');
    this.pen = this.canvas.getContext('2d');
    this.shades = root.querySelector('.shades');
    this.state = {};
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.px = this.py = null;
    this.vx = this.vy = 0;
    this.breeze = 1;
    this.fit(true);

    new ResizeObserver(() => this.fit()).observe(root);
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; if (this.seen) this.wake(); }).observe(root);
    root.addEventListener('pointermove', e => { this.point(e); this.wake(.35); });
    root.addEventListener('pointerleave', () => { if (!this.held) this.px = null; });
    addEventListener('pointerup', () => { this.held = null; });
    addEventListener('pointercancel', () => { this.held = null; });
    this.calm.addEventListener('change', () => this.wake());
  }

  // Build (or rebuild) the tree for the current size, keeping any motion.
  fit(first, force) {
    const { width: W, height: H } = this.root.getBoundingClientRect();
    if (!W || (!force && W === this.W && H === this.H)) return;
    this.W = W; this.H = H;
    const d = this.d = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = W * d; this.canvas.height = H * d;
    const plan = this.layout(W, H);
    this.k = plan.k; this.ox = plan.ox || 0; this.x = plan.x; this.tail = plan.tail;
    this.arms = []; this.pieces = [];
    this.root.style.setProperty('--k', this.k);
    this.tree = this.join(plan.tree, null, '0');
    // Shadows take their size from the piece they belong to
    const sizes = this.pieces.map(({ el }) => { const s = getComputedStyle(el); return ['--w', '--h'].map(v => [v, s.getPropertyValue(v)]); });
    this.pieces.forEach(({ el }, i) => sizes[i].forEach(([v, size]) => el.shade.style.setProperty(v, size)));
    const used = new Set(this.pieces.map(p => p.id));
    this.root.querySelectorAll('.pc').forEach(el => {
      el.hidden = !used.has(el.id);
      if (el.shade) el.shade.hidden = el.hidden;
    });
    if (first && !this.calm.matches) {
      this.arms.forEach((a, i) => { a.s.t = (i ? .07 : .04) * (i % 2 ? 1 : -1); a.s.y = .28 * (i % 2 ? -1 : 1); });
      this.pieces.forEach((p, i) => { p.s.t = (p.damp ? .05 : .13) * Math.sin(i * 2.1); });
    }
    this.wake(first ? 1 : .2);
    this.draw();
    this.onfit?.();
  }

  join(n, parent, key) {
    const s = this.state[key] ??= { t: 0, tv: 0, y: 0, yv: 0 };
    const node = { ...n, parent, s, seed: key.length * 1.7 + (parseInt(key.slice(-2), 10) || 0) };
    n.node = node;
    if (n.ends) {
      node.len = Math.max(...n.ends.map(e => Math.abs(e[0])));
      this.arms.push(node);
      node.ends = n.ends.map(([dx, child], i) => ({ dx, dy: node.sag * dx * dx, child: child && this.join(child, node, key + '-' + i) }));
    } else if (n.id) {
      node.el = this.root.querySelector('#' + n.id);
      if (!node.el.shade) this.prepare(node.el);
      this.pieces.push(node);
    }
    return node;
  }

  // Give a piece its shadow and let people grab it.
  prepare(el) {
    const shade = el.shade = document.createElement('div');
    shade.className = 'shade ' + (el.dataset.shade || '');
    const copy = el.querySelector('.in').cloneNode(true);
    copy.querySelectorAll('.cap').forEach(x => x.remove());
    copy.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
    copy.querySelectorAll('img').forEach(x => { x.alt = ''; });
    shade.append(copy);
    this.shades.append(shade);
    el.addEventListener('pointerdown', e => {
      if (e.button) return;
      this.held = this.pieces.find(p => p.el === el);
      this.point(e);
      this.pulled = 0;
      this.wake(.35);
    });
    el.addEventListener('click', e => { if (this.pulled > 8) e.preventDefault(); });
    el.addEventListener('dragstart', e => e.preventDefault());
  }

  point(e) {
    const r = this.root.getBoundingClientRect();
    const x = (e.clientX - r.left - this.ox) / this.k, y = (e.clientY - r.top) / this.k;
    if (this.px !== null) {
      this.vx = this.vx * .6 + (x - this.px) * 24;
      this.vy = (y - this.py) * 60;
      if (this.held) this.pulled += Math.abs(x - this.px) + Math.abs(y - this.py);
    }
    this.px = x; this.py = y;
  }

  // Tilt the first arm for good, as if one side were heavier.
  lean(angle) { this.tilt = angle; this.wake(.2); }

  wake(breeze = 0) {
    this.breeze = Math.min(1, Math.max(this.breeze, breeze));
    if (this.calm.matches) { this.arms.forEach(a => { a.s.t = a.parent ? 0 : this.tilt || 0; a.s.y = 0; }); this.pieces.forEach(p => { p.s.t = p.s.y = 0; }); this.draw(); return; }
    if (this.running || this.seen === false) return;
    this.running = true;
    let last = performance.now();
    const tick = now => {
      const dt = Math.min(.032, Math.max(.001, (now - last) / 1000));
      last = now;
      const energy = this.step(dt, now / 1000);
      this.draw();
      if (this.seen === false || (energy < .0006 && this.breeze < .004 && !this.held)) { this.running = false; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  place(n, x, y, z) {
    n.x0 = x; n.y0 = y; n.Z = z;
    if (!n.ends) { n.X = x - Math.sin(n.s.t) * n.wire; n.Y = y + Math.cos(n.s.t) * n.wire; return; }
    n.X = x; n.Y = y + n.wire;
    const c = Math.cos(n.s.y), s = Math.sin(n.s.y), ct = Math.cos(n.s.t), st = Math.sin(n.s.t);
    n.at = (dx, dy) => [n.X + dx * c * ct - dy * st, n.Y + dx * c * st + dy * ct, z + dx * s];
    for (const e of n.ends) { e.p = n.at(e.dx, e.dy); if (e.child) this.place(e.child, ...e.p); }
  }

  step(dt, T) {
    const wind = this.px === null ? 0 : Math.max(-900, Math.min(900, this.vx));
    this.vx *= Math.pow(.02, dt); this.vy *= Math.pow(.02, dt);
    this.breeze *= Math.pow(.62, dt);
    const near = (x, y, spread) => { if (this.px === null) return 0; const a = x - this.px, b = y - this.py; return Math.exp(-(a * a + b * b) / spread); };
    let energy = 0;
    for (const a of this.arms) {
      const s = a.s, rest = a.parent ? 0 : this.tilt || 0;
      let pull = 0, turn = 0;
      for (const e of a.ends) {
        const f = near(e.p[0], e.p[1] + 60, 26000), side = e.dx / a.len;
        pull += side * f * this.vy * .004;
        turn += side * f * wind * .006;
        if (this.held && this.above(this.held, e.child)) pull += side * Math.max(-160, Math.min(160, this.py - this.held.Y - this.held.mid)) * .035;
      }
      s.tv += ((a.stiff || 14) * (rest - s.t) - 1.5 * s.tv + pull) * dt;
      s.t = Math.max(-.34, Math.min(.34, s.t + s.tv * dt));
      const drift = this.breeze * (a.still ?? 1) * (.16 * Math.sin(T * .5 + a.seed) + .08 * Math.sin(T * .9 + a.seed * 2));
      s.yv += (3 * (drift - s.y) - 1.4 * s.yv + turn) * dt;
      s.y = Math.max(-.8, Math.min(.8, s.y + s.yv * dt));
      energy += s.tv * s.tv + s.yv * s.yv + Math.abs(rest - s.t) * .1;
    }
    this.place(this.tree, this.x, 0, 0);
    for (const p of this.pieces) {
      const s = p.s, L = p.wire + p.mid, v = s.px === undefined ? 0 : (p.x0 - s.px) / dt;
      const push = s.px === undefined ? 0 : Math.max(-1500, Math.min(1500, (v - s.pv) / dt));
      s.px = p.x0; s.pv = v;
      let q = -near(p.X, p.Y + p.mid, 2 * p.mid * p.mid + 5000) * wind * .012 * (90 / L) + push / L * .5;
      if (this.held === p && this.px !== null) q += (Math.atan2(p.x0 - this.px, Math.max(40, this.py - p.y0)) - s.t) * 60 - s.tv * 6;
      s.tv += (-(1500 / L) * Math.sin(s.t) - (p.damp || 1.3) * s.tv + q) * dt;
      s.t = Math.max(-1, Math.min(1, s.t + s.tv * dt));
      s.y = this.breeze * (p.turn ?? .3) * Math.sin(T * .8 + p.seed) + p.parent.s.y * .5;
      energy += s.tv * s.tv + Math.abs(s.t) * .02;
    }
    return energy;
  }

  above(n, target) { for (; n; n = n.parent) if (n === target) return true; return false; }

  draw() {
    this.place(this.tree, this.x, 0, 0);
    const { pen, d, k, ox } = this, seg = (a, b, c, e, w) => { pen.lineWidth = w; pen.beginPath(); pen.moveTo(a, b); pen.lineTo(c, e); pen.stroke(); };
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, this.canvas.width, this.canvas.height);
    pen.lineCap = 'round';
    for (const front of [false, true]) {
      const o = front ? 0 : 1, min = 1 / k;
      pen.setTransform(d * k, 0, 0, d * k, d * (ox + o * 30 * k), d * o * 38 * k);
      pen.strokeStyle = front ? '#14171c' : 'rgba(24,86,82,.25)';
      const wire = Math.max(front ? 1.6 : 3, min * 1.2);
      if (this.tail) { const e = this.tail(this); seg(e[0], e[1], e[2], this.H / k + 60, wire); }
      for (const a of this.arms) {
        seg(a.x0, a.y0, a.X, a.Y, wire);
        const lo = Math.min(0, ...a.ends.map(e => e.dx)), hi = Math.max(0, ...a.ends.map(e => e.dx));
        pen.lineWidth = Math.max(front ? 5 : 8, min * 2.6);
        pen.beginPath();
        for (let i = 0; i <= 40; i++) { const x = lo + (hi - lo) * i / 40, p = a.at(x, a.sag * x * x); i ? pen.lineTo(p[0], p[1]) : pen.moveTo(p[0], p[1]); }
        pen.stroke();
        if (front) for (const e of a.ends) { pen.lineWidth = Math.max(2.4, min * 1.4); pen.beginPath(); pen.arc(e.p[0], e.p[1] + 5, Math.max(5, min * 3.4), 0, 7); pen.stroke(); }
      }
      for (const p of this.pieces) { const r = p.reach ?? 4; seg(p.x0, p.y0 + 8, p.X - Math.sin(p.s.t) * r, p.Y + Math.cos(p.s.t) * r, wire); }
    }
    for (const p of this.pieces) {
      const X = ox + p.X * k, Y = p.Y * k, c = k * Math.cos(p.s.y), far = 30 + p.Z * .14;
      p.el.style.transform = `translate(${X}px,${Y}px) rotate(${p.s.t}rad) scale(${c},${k})`;
      p.el.shade.style.transform = `translate(${X + far * k}px,${Y + (far + 8) * k}px) rotate(${p.s.t}rad) scale(${c},${k})`;
    }
  }
};
