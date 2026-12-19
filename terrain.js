"use strict";

// Each mesh vertex interpolates the monthly hourly totals in the UCI workbook.
// Annotations and pointer targets always use the original, unsmoothed cells.
(() => {
  const canvas = document.getElementById("landscape");
  const ctx = canvas.getContext("2d");
  const area = canvas.parentElement;
  const label = document.getElementById("peak");
  const cursor = document.getElementById("terrain-cursor");
  const motion = document.getElementById("motion");
  const controls = document.querySelectorAll("[data-field]");
  const data = rfmData.hourly;
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  const units = ["笔订单", "位客户", "英镑"];
  const fmt = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
  let playing = !media.matches;
  let visible = false;
  let width = 0;
  let height = 0;
  let phase = 0;
  let previous = 0;
  let field = 0;
  let frame;
  let targetX = 0;
  let targetY = 0;
  let yaw = 0;
  let tilt = 0;
  let pointer;
  let selectedCell;
  let leftEdge = 0;
  let rightEdge = 0;
  const clamp = (t, a, b) => Math.max(a, Math.min(b, t));
  const dots = Array.from({ length: 134 }, (_, i) => ({
    x: (i * 0.618033989) % 1, y: (Math.sin(i * 281.23) + 1) / 2,
    size: .35 + .9 * (i % 7) / 7,
  }));
  const anchors = [];
  data.forEach((hours, month) => hours.forEach((values, hour) => {
    if (hour >= 6 && hour <= 21) anchors.push({ month, hour, values });
  }));

  const peaks = units.map((_, key) => anchors.reduce((a, b) => a.values[key] > b.values[key] ? a : b));

  function cubic(a, b, c, d, t) {
    return b + .5 * t * (c - a + t * (2*a - 5*b + 4*c - d + t*(3*(b - c) + d - a)));
  }

  function sample(u, v, key) {
    const x = 5 + u * 17;
    const z = 10 - v * 10;
    const i = Math.floor(x);
    const j = Math.floor(z);
    function row(n) {
      const values = data[clamp(n, 0, 10)];
      return cubic(values[i - 1][key], values[i][key], values[i + 1][key], values[Math.min(i + 2, 23)][key], x - i);
    }
    return clamp(cubic(row(j - 1), row(j), row(j + 1), row(j + 2), z - j) / peaks[key].values[key], 0, 1);
  }

  const rows = window.innerWidth < 800 ? 60 : 90;
  const cols = window.innerWidth < 800 ? 136 : 204;
  const meshes = units.map((_, key) =>
    Array.from({ length: rows + 1 }, (_, z) =>
      Float32Array.from({ length: cols + 1 }, (_, x) => sample(x / cols, z / rows, key))
    )
  );
  let displayed = meshes[0].map((line) => line.slice());
  let transition = false;

  function setSize() {
    width = area.clientWidth;
    height = area.clientHeight;
    const bounds = area.getBoundingClientRect();
    leftEdge = Math.max(5, 12 - bounds.left);
    rightEdge = Math.min(width - 4, document.documentElement.clientWidth - bounds.left - 12);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint();
  }

  function project(u, v, value) {
    const perspective = 1 + (v - .5) * .22;
    const x = .52 + (u - .5) * .92 * perspective + (.5 - v) * (.31 + yaw);
    const y = .50 + .36 * v + (u - .5) * (.17 + tilt) - value * .32 * perspective;
    return [x * width, y * height];
  }

  function renderSurface() {
    const lineColor = ctx.createLinearGradient(0, 0, width, 0);
    const pointColor = ctx.createLinearGradient(0, 0, width, 0);
    const haze = ctx.createLinearGradient(0, 0, width, 0);
    const colors = [[0,"#1c688c"], [.25,"#2da9fc"], [.48,"#65f7ff"], [.64,"#65f6e0"], [.82,"#659aff"], [1,"#8c83fe"]];
    colors.forEach(([t, hex]) => {
      lineColor.addColorStop(t, hex);
      pointColor.addColorStop(t, hex);
      haze.addColorStop(t, hex + "1c");
    });

    const prior = [];
    for (let z = 0; z <= rows; z++) {
      const v = z / rows;
      const curve = new Path2D();
      const dotsPath = new Path2D();
      const cross = new Path2D();
      const ridge = new Path2D();
      const points = displayed[z];
      const edge = Math.min(1, (rows - z + 1) / 15);
      for (let x = 0; x <= cols; x++) {
        const u = x / cols;
        const amount = points[x];
        const [px, py] = project(u, v, amount);
        if (x === 0) curve.moveTo(px, py);
        else curve.lineTo(px, py);
        if (z && x % 6 === 0) {
          cross.moveTo(prior[x][0], prior[x][1]);
          cross.lineTo(px, py);
        }
        prior[x] = [px, py];
        if (x % 2 === 0) {
          const size = (.52 + .58 * amount + .38 * v) * Math.min(1, width / 500);
          dotsPath.moveTo(px + size, py);
          dotsPath.arc(px, py, size, 0, Math.PI * 2);
          if ((x + z * 2) % 29 === 0 && amount > .24) {
            ridge.moveTo(px + 1.6, py);
            ridge.arc(px, py, 1.6, 0, Math.PI * 2);
          }
        }
      }
      const wash = new Path2D(curve);
      wash.lineTo(width * 1.3, height);
      wash.lineTo(-width * .3, height);
      wash.closePath();
      ctx.globalAlpha = .17 * edge;
      ctx.fillStyle = "#060e1e";
      ctx.fill(wash);
      ctx.globalAlpha = .14 * edge;
      ctx.fillStyle = haze;
      ctx.fill(wash);
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = .58;
      ctx.globalAlpha = edge * .21;
      ctx.stroke(cross);
      const shine = Math.pow((Math.cos(v * 8 + phase * 1.12) + 1) / 2, 5);
      ctx.lineWidth = z % 9 === 0 ? 1.05 : .65;
      ctx.globalAlpha = edge * (z % 9 === 0 ? .72 : .26 + shine * .43);
      ctx.stroke(curve);
      ctx.fillStyle = pointColor;
      ctx.globalAlpha = edge * (.6 + .35 * shine);
      ctx.fill(dotsPath);
      ctx.fillStyle = "#d2fffc";
      ctx.fill(ridge);
    }
    ctx.globalAlpha = 1;
  }

  function annotate(item, node, permanent) {
    const { x, y, month, hour, values } = item;
    const text = `${month + 1} 月 · ${String(hour).padStart(2,"0")}:00–${hour + 1}:00`;
    const markup = `<span>${text}</span><b>${fmt.format(values[field])} ${units[field]}</b>`;
    if (node.dataset.stamp !== markup) {
      node.innerHTML = markup;
      node.dataset.stamp = markup;
    }
    const isRight = x < width * .68 && x + node.offsetWidth + 48 < rightEdge;
    const delta = permanent ? (width < 490 ? 23 : 44) : 15;
    const tx = clamp(x + (isRight ? delta : -node.offsetWidth - delta), leftEdge, rightEdge - node.offsetWidth);
    const ty = Math.max(3, y - node.offsetHeight - (permanent ? 26 : 10));
    node.style.transform = `translate3d(${tx}px,${ty}px,0)`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, ty + node.offsetHeight * .6);
    ctx.lineTo(isRight ? tx : tx + node.offsetWidth, ty + node.offsetHeight * .6);
    ctx.strokeStyle = "#91edffe0";
    ctx.lineWidth = .9;
    ctx.stroke();
    ctx.fillStyle = "#bcfff9";
    ctx.beginPath();
    ctx.arc(x, y, 3.1, 0, 2 * Math.PI);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 7.5 + Math.sin(phase * 2), 0, 2 * Math.PI);
    ctx.stroke();
  }

  function paint() {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    if (transition) {
      let largest = 0;
      displayed.forEach((line, z) => {
        for (let x = 0; x <= cols; x++) {
          const diff = meshes[field][z][x] - line[x];
          line[x] += diff * .24;
          largest = Math.max(largest, Math.abs(diff));
        }
      });
      transition = largest > .001;
    }
    ctx.fillStyle = "#91d8ff";
    dots.forEach((dot, i) => {
      ctx.globalAlpha = .14 + .3 * (1 + Math.sin(i + phase));
      ctx.beginPath();
      ctx.arc(width * dot.x, height * (.045 + .72 * dot.y) + Math.sin(i + phase * .5) * 9, dot.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    renderSurface();
    let best = Math.min(width / 14, 44);
    let nearest;
    for (const item of anchors) {
      const u = (item.hour - 5) / 17;
      const v = (10 - item.month) / 10;
      [item.x, item.y] = project(u, v, displayed[Math.round(v * rows)][Math.round(u * cols)]);
      if (pointer && item.values[field] > 0) {
        const distance = Math.hypot(pointer.x - item.x, pointer.y - item.y);
        if (distance < best) {
          nearest = item;
          best = distance;
        }
      }
    }
    if (selectedCell) nearest = selectedCell;
    label.hidden = Boolean(nearest);
    cursor.hidden = !nearest;
    if (nearest) annotate(nearest, cursor, false);
    else annotate(peaks[field], label, true);
  }

  function update(timestamp) {
    frame = 0;
    if (!visible || document.hidden) return;
    const delta = timestamp - previous;
    if (delta > 40) {
      previous = timestamp;
      if (playing) phase += Math.min(80, delta) * .001;
      yaw += ((playing ? Math.sin(phase * .63) * .055 + targetX : 0) - yaw) * .12;
      tilt += ((playing ? Math.cos(phase * .53) * .057 + targetY : 0) - tilt) * .12;
      paint();
    }
    if (playing || transition) schedule();
  }
  function schedule() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(update);
  }
  function setMotion(enabled) {
    playing = enabled;
    motion.classList.toggle("paused", !playing);
    motion.title = playing ? "暂停动画" : "播放动画";
    motion.setAttribute("aria-label", motion.title);
    if (playing) schedule();
    else if (transition) {
      displayed = meshes[field].map((line) => line.slice());
      transition = false;
      paint();
    }
  }
  controls.forEach((button) => button.addEventListener("click", () => {
    selectedCell = null;
    field = Number(button.dataset.field);
    controls.forEach((control) => control.setAttribute("aria-pressed", String(control === button)));
    pointer = null;
    if (playing) transition = true;
    else displayed = meshes[field].map((line) => line.slice());
    paint();
    schedule();
  }));
  area.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    selectedCell = null;
    const { left, top } = area.getBoundingClientRect();
    pointer = { x: event.clientX - left, y: event.clientY - top };
    targetX = (pointer.x / width - .5) * .13;
    targetY = (pointer.y / height - .5) * .22;
    if (!playing) paint();
  });
  area.addEventListener("pointerleave", () => {
    targetX = targetY = 0;
    pointer = null;
    if (!playing) paint();
  });
  area.addEventListener("click", (event) => {
    selectedCell = null;
    const rect = area.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    paint();
  });
  area.addEventListener("keydown", event => {
    if (!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Escape"].includes(event.key)) return;
    event.preventDefault();
    pointer = null;
    const active = selectedCell || peaks[field];
    const hour = clamp(active.hour + Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft"), 6, 21);
    const month = clamp(active.month + Number(event.key === "ArrowUp") - Number(event.key === "ArrowDown"), 0, 10);
    selectedCell = event.key === "Escape" ? null : anchors.find(item => item.month === month && item.hour === hour);
    paint();
  });
  area.addEventListener("blur", () => {
    selectedCell = pointer = null;
    paint();
  });
  motion.addEventListener("click", () => setMotion(!playing));
  media.addEventListener("change", () => setMotion(!media.matches));
  document.addEventListener("visibilitychange", schedule);
  new ResizeObserver(setSize).observe(area);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
  }).observe(area);
  setMotion(playing);
  setSize();
})();
