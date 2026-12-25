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
  draw('rect', { x: -36, y: 48, width: 72, height: 46, rx: 7, class: 'block' }, weight);
  draw('text', { x: 0, y: 71, class: 'blocktext' }, weight).textContent = '15 N';

  sensors.forEach(([a, b], i) => {
    const [x1, y1] = at(a), [x2, y2] = at(b), x = (x1 + x2) / 2, y = (y1 + y2) / 2;
    draw('circle', { cx: x, cy: y, r: 20, class: 'tag' });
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
    li.innerHTML = `<h3>Sensor ${i + 1}</h3><p class="kind"></p><p class="bar want"><span>Predicted</span><i></i><b></b></p><p class="bar got"><span>Measured</span><i></i><b></b></p>`;
    return list.appendChild(li);
  });
  const set = (row, cls, v) => {
    row.querySelector(`${cls} b`).textContent = `${Math.abs(v).toFixed(1)} N`;
    row.querySelector(`${cls} i`).style.transform = `scaleX(${Math.abs(v) / 15})`;
  };
  function show(n) {
    weight.style.transform = `translate(${at([n + 1, 0])[0]}px,${Y0}px)`;
    rows.forEach((row, i) => {
      const p = predicted[i][n], m = measured[i][n], quiet = Math.abs(m) < QUIET && Math.abs(p) < QUIET;
      const kind = quiet ? 'none' : m < 0 ? 'pull' : 'push';
      row.dataset.kind = live[i].dataset.kind = kind;
      live[i].style.strokeWidth = 9 + Math.abs(m) * 0.8;
      row.querySelector('.kind').textContent = { none: 'Almost no force', pull: 'Being pulled (tension)', push: 'Being pushed (compression)' }[kind];
      set(row, '.want', p);
      set(row, '.got', m);
    });
  }
  show(Math.max(0, radios.findIndex(r => r.checked)));
})();
