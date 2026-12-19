"use strict";

const byId = (id) => document.getElementById(id);
const channelLabels = { all: "全部渠道", community: "社群推荐", content: "内容自然流量", paid: "付费推广" };
const metricNames = { activation: "行动激活率", conversion: "访客注册率", retention: "D7 留存率" };
const fields = ["visitors", "signups", "activated", "retained"];
const weeks = [...new Set(growthData.map((row) => row.week))];
const number = new Intl.NumberFormat("zh-CN");
const pct = (value) => `${(value * 100).toFixed(1)}%`;
const shortDate = (iso) => iso.slice(5).replace("-", "/");
const daysAfter = (iso, extra) => {
  const day = new Date(`${iso}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + extra);
  return day.toISOString().slice(0, 10);
};
const totals = (rows) => Object.fromEntries(fields.map((field) => [
  field, rows.reduce((sum, row) => sum + row[field], 0),
]));
const rates = (row) => ({
  conversion: row.signups / row.visitors,
  activation: row.activated / row.signups,
  retention: row.retained / row.signups,
});

let activeWeeks, filtered, trendSeries;
function renderTrend() {
  const metric = byId("trend-metric").value;
  trendSeries = activeWeeks.map((week) => rates(totals(filtered.filter((row) => row.week === week)))[metric]);
  drawTrend();
  byId("trend-table").innerHTML = `<table><thead><tr><th scope="col">访问周起始日</th><th scope="col">${metricNames[metric]}</th></tr></thead><tbody>${activeWeeks.map((week, index) => `<tr><th scope="row">${week}</th><td>${pct(trendSeries[index])}</td></tr>`).join("")}</tbody></table>`;
}

function renderDashboard() {
  const channel = byId("channel").value;
  activeWeeks = weeks.slice(-Number(byId("period").value));
  const periodRows = growthData.filter((row) => activeWeeks.includes(row.week));
  filtered = periodRows.filter((row) => channel === "all" || row.channel === channel);

  const total = totals(filtered);
  const rate = rates(total);
  byId("range").textContent = `${activeWeeks[0]} 至 ${daysAfter(activeWeeks.at(-1), 6)} · ${channelLabels[channel]}`;
  const cards = [
    ["首次访问人数", number.format(total.visitors), "按用户去重"],
    [metricNames.conversion, pct(rate.conversion), `${number.format(total.signups)} 人注册`],
    [metricNames.activation, pct(rate.activation), `${number.format(total.activated)} 人完成首个行动`],
    [metricNames.retention, pct(rate.retention), `${number.format(total.retained)} 人第 7 日活跃`],
  ];
  byId("kpis").innerHTML = cards.map(([label, value, detail]) => `<div class="kpi"><span>${label}</span><strong>${value}</strong><small>${detail}</small></div>`).join("");
  const funnel = [
    ["首次访问", total.visitors, "漏斗起点"],
    ["完成注册", total.signups, `上一步转化 ${pct(rate.conversion)}`],
    ["完成首个绿色行动", total.activated, `上一步转化 ${pct(rate.activation)}`],
  ];
  byId("funnel").innerHTML = funnel.map(([label, count, detail]) => `
    <div class="funnel-row">
      <div class="funnel-label"><span>${label} <small>${detail}</small></span><strong>${number.format(count)}</strong></div>
      <div class="bar-track" aria-hidden="true"><div class="bar-fill" style="width:${pct(count / total.visitors)}"></div></div>
    </div>`).join("");

  const unregistered = total.visitors - total.signups;
  const inactive = total.signups - total.activated;
  if (channel === "all") {
    const ranking = Object.keys(channelLabels).filter((key) => key !== "all").map((key) => ({
      key, rate: rates(totals(periodRows.filter((row) => row.channel === key))).activation,
    })).sort((a, b) => b.rate - a.rate);
    const [top, , bottom] = ranking;
    byId("insight").textContent = `当前周期，${channelLabels[top.key]}激活率为 ${pct(top.rate)}，比${channelLabels[bottom.key]}高 ${((top.rate - bottom.rate) * 100).toFixed(1)} 个百分点。可先排查低激活渠道的注册后引导，按渠道做随机分流，再比较行动激活率与 D7 留存率。`;
  } else {
    byId("insight").textContent = `该渠道有 ${number.format(unregistered)} 位访客未在 24 小时内注册，另有 ${number.format(inactive)} 位注册用户未在注册后 24 小时内完成首个行动。可用分步埋点定位流失，再分别验证注册流程和新手引导。`;
  }
  renderBenchmark(periodRows, channel);
  updateScenario();
  renderTrend();
}

function updateScenario() {
  const total = totals(filtered);
  const { conversion, activation } = rates(total);
  const next = (id, rate) => {
    const slider = byId(id + "-lift");
    const lift = Number(slider.value);
    const value = Math.min(1, rate + lift / 100);
    const label = "提高 " + ((value - rate) * 100).toFixed(1) + " 个百分点";
    byId(id + "-value").textContent = `${pct(rate)} → ${pct(value)}`;
    slider.setAttribute("aria-valuetext", label);
    byId(id + "-value").dataset.lift = label;
    return value;
  };
  const projected = Math.round(total.visitors * next("signup", conversion) * next("action", activation));
  const delta = projected - total.activated;
  byId("increment").textContent = `${delta ? "+" : ""}${number.format(delta)} 人`;
  byId("projection").textContent = `${number.format(total.activated)} 人 → ${number.format(projected)} 人`;
  const signupGain = total.visitors * .01 * activation;
  const actionGain = total.signups * .01;
  byId("sensitivity").textContent = `单独提高 1 个百分点，改善注册率预计可多激活 ${signupGain.toFixed(1)} 人，改善激活率预计可多激活 ${actionGain.toFixed(1)} 人。若两者投入相当，可优先测试${signupGain >= actionGain ? "简化注册流程" : "优化首次行动引导"}。`;
}
["signup-lift","action-lift"].forEach(id => byId(id).addEventListener("input",updateScenario));
byId("reset-lift").addEventListener("click", () => {
  byId("signup-lift").value = byId("action-lift").value = 0;
  updateScenario();
});

function downloadCsv() {
  const rows = [["访问周起始日", "渠道", "首次访问人数", "注册人数", "激活人数", "D7留存人数", "访客注册率", "行动激活率", "D7留存率"]];
  filtered.forEach((row) => {
    const rate = rates(row);
    rows.push([row.week, channelLabels[row.channel], ...fields.map((field) => row[field]), pct(rate.conversion), pct(rate.activation), pct(rate.retention)]);
  });
  const blob = new Blob(["\uFEFF", rows.map((row) => row.join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `绿色行动模拟数据-${byId("channel").value}-${activeWeeks.length}周.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const water = {
  qiyi: {
    1: [["KCWS-PSO-SVR", .1887, .0668, .0700], ["SVR", .2374, .1100, .1215], ["PSO-SVR", .2129, .0730, .0800], ["SGWS-PSO-SVR", .1930, .0683, .0800], ["KMC-PSO-MSVR", .2008, .0699, .0800], ["GRU", .2790, .1777, .1995], ["LSTM", .3006, .1903, .2131], ["PSO-KELM", .2170, .0834, .0920], ["PSO-LSSVR", .2226, .0864, .0952]],
    3: [["KCWS-PSO-SVR", .4284, .1972, .2182], ["GRU", .5893, .4433, .4998], ["LSTM", .6229, .4788, .5397]],
  },
  libu: {
    1: [["KCWS-PSO-SVR", .0463, .0210, .0098], ["SVR", .0679, .0551, .0256], ["PSO-SVR", .0409, .0247, .0115], ["SGWS-PSO-SVR", .0468, .0213, .0099], ["KMC-PSO-MSVR", .0467, .0232, .0108], ["GRU", .0630, .0515, .0240], ["LSTM", .0636, .0518, .0241], ["PSO-KELM", .0545, .0390, .0181], ["PSO-LSSVR", .0430, .0298, .0139]],
    3: [["KCWS-PSO-SVR", .1637, .1168, .0545], ["GRU", .1724, .1417, .0658], ["LSTM", .1958, .1606, .0747]],
  },
};

function renderWater() {
  const measure = Number(byId("error-metric").value) + 1;
  const unit = measure === 3 ? "%" : " 米";
  const rows = [...water[byId("reservoir").value][byId("horizon").value]].sort((a, b) => a[measure] - b[measure]);
  const smallest = rows[0][measure];
  const max = rows.at(-1)[measure];
  const barRows = rows.map((row) => `
    <div class="water-row">
      <div class="water-label"><span>${row[0]}</span><strong>${row[measure].toFixed(4)}${unit}</strong></div>
      <div class="bar-track" aria-hidden="true"><div class="bar-fill ${row[measure] === smallest ? "best" : ""}" style="width:${pct(row[measure] / max)}"></div></div>
    </div>`);
  byId("water-results").innerHTML = `<p class="water-summary">此口径下，${rows.filter((row) => row[measure] === smallest).map((row) => row[0]).join("、")}的误差最小。</p>${barRows.join("")}`;
}

["channel", "period"].forEach((id) => byId(id).addEventListener("change", renderDashboard));
["reservoir", "horizon", "error-metric"].forEach((id) => byId(id).addEventListener("change", renderWater));
byId("trend-metric").addEventListener("change", renderTrend);
byId("download").addEventListener("click", downloadCsv);
byId("open-metrics").addEventListener("click", () => openCase("metrics-details"));
document.querySelectorAll("[data-dialog]").forEach((button) => {
  button.addEventListener("click", () => openCase(button.dataset.dialog));
});
document.querySelectorAll(".close").forEach((button) => {
  button.addEventListener("click", () => button.closest("dialog").close());
});
document.querySelectorAll("[data-category]").forEach((button, _, buttons) => {
  button.addEventListener("click", () => {
    buttons.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    document.querySelectorAll("[data-case]").forEach((card) => {
      card.hidden = button.dataset.category !== "all" && card.dataset.case !== button.dataset.category;
      if (!card.hidden) reveal(card);
    });
  });
});


const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const byChannel = ["community", "content", "paid"];
const modelResults = {
  city: {
    names: ["线性回归", "随机森林", "SVR", "XGBoost"],
    "R²": [.245, .817, .143, .620],
    MAE: [1630, 620, 1760, 1100],
    RMSE: [2280, 900, 2430, 1610],
  },
  flood: { names: ["MLP", "线性回归", "随机森林"], MAE: [.015467, .015835, .024400], MSE: [.000400, .000405, .000900] },
  phos: { names: ["PCA + XGBoost", "PCA + 网格搜索", "PCA + 粒子群"], RMSE: [.013505, .013316, .012982], MAE: [.0091498, .0089762, .0084525] },
};
const carbonForecast = [
  [61.186, 59.307, 63.064], [61.288, 58.728, 63.848], [61.418, 58.327, 64.509],
  [61.446, 57.986, 64.906], [61.444, 57.710, 65.179], [61.425, 57.442, 65.408],
  [61.410, 57.190, 65.630], [61.405, 56.952, 65.858], [61.406, 56.725, 66.086], [61.408, 56.510, 66.307],
];
const indirect = [["内疚", .196, .090, .329], ["身体焦虑", .244, .116, .394]];

function reveal(element) {
  if (!prefersReduced.matches && element.animate) {
    element.animate([{opacity: .4, transform: "translateY(9px)"}, {opacity: 1, transform: "translateY(0)"}],
      {duration: 420, easing: "cubic-bezier(.18,.72,.22,1)"});
  }
}

function openCase(id) {
  const dialog = byId(id);
  dialog.showModal();
  dialog.scrollTop = 0;
  reveal(dialog.querySelector(".modal"));
}
document.querySelectorAll("dialog").forEach(dialog => {
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
});

function evidenceChart(target, names, values, decimals, higherIsBetter, caption) {
  const best = higherIsBetter ? Math.max(...values) : Math.min(...values);
  const max = Math.max(...values);
  const bars = values.map((value, index) => `<div class="water-row">
    <div class="water-label"><span>${names[index]}</span><strong>${value.toFixed(decimals)}</strong></div>
    <div class="bar-track"><div class="bar-fill ${value === best ? "best" : ""}" style="width:${pct(value / max)}"></div></div>
    </div>`);
  byId(target).innerHTML = `<p class="chart-note">${caption}</p>${bars.join("")}`;
}

document.querySelectorAll("[data-model]").forEach(select => {
  function redraw() {
    const id = select.dataset.model;
    const data = modelResults[id];
    const metric = select.value;
    const fit = metric === "R²";
    const precision = id === "city" ? (fit ? 3 : 0) : (id === "phos" && metric === "MAE" ? 7 : 6);
    const caption = fit ? "决定系数越高，拟合越好" : `${metric} 越低越好${id === "city" ? "，按原表倍率还原" : ""}`;
    evidenceChart(id + "-viz", data.names, data[metric], precision, fit, caption);
  }
  select.addEventListener("change", redraw);
  redraw();
});
evidenceChart("survey-viz", ["环境价值观", "行为意愿"], [.144, .230], 3, true, "标准化回归系数 β，因变量为低碳消费水平");
byId("market-viz").innerHTML = indirect.map(([label, estimate, low, high]) => `
  <div class="interval-row">
    <div class="water-label"><span>${label}</span><b>${estimate.toFixed(3)}　[${low.toFixed(3)}, ${high.toFixed(3)}]</b></div>
    <div class="interval-line"><i style="left:${pct(low / .45)};width:${pct((high - low) / .45)}"></i><b style="left:${pct(estimate / .45)}"></b></div>
  </div>`).join("") + '<div class="scale"><span>0</span><span>中介效应与 95% 置信区间</span><span>0.45</span></div>';
byId("carbon-viz").innerHTML = '<div class="band" aria-hidden="true">' +
  carbonForecast.map(([mean, low, high]) => `<span><i style="bottom:${pct((low-55)/13)};height:${pct((high-low)/13)}"></i><b style="bottom:${pct((mean-55)/13)}"></b></span>`).join("") +
  '</div><div class="scale"><span>第 1 步</span><span>点预测及 95% 区间</span><span>第 10 步</span></div>' +
  '<details><summary>查看预测值与区间（元/吨）</summary><table><thead><tr><th>步长</th><th>预测值</th><th>下限</th><th>上限</th></tr></thead><tbody>' +
  carbonForecast.map((row, index) => `<tr><th>${index+1}</th>${row.map(n => `<td>${n.toFixed(3)}</td>`).join("")}</tr>`).join("") +
  '</tbody></table></details>';

function renderBenchmark(rows, selected) {
  const comparison = byChannel.map(channel => {
    const counts = totals(rows.filter(row => row.channel === channel));
    return {channel, ...rates(counts), visitors: counts.visitors, perVisit: counts.activated / counts.visitors};
  });
  const columns = ["visitors", "conversion", "activation", "retention", "perVisit"];
  const table = comparison.map(row => {
    const cells = columns.map(key => {
      const leading = row[key] === Math.max(...comparison.map(group => group[key]));
      return `<td class="${leading ? "leading" : ""}">${key === "visitors" ? number.format(row[key]) : pct(row[key])}</td>`;
    });
    return `<tr class="${selected === row.channel ? "chosen" : ""}"><th scope="row"><button data-channel="${row.channel}">${channelLabels[row.channel]} ↗</button></th>${cells.join("")}</tr>`;
  });
  byId("benchmark").innerHTML = `<table><thead><tr><th scope="col">渠道</th><th scope="col">访客数</th><th scope="col">注册率</th><th scope="col">激活率</th><th scope="col">D7 留存率</th><th scope="col">激活人数 / 访客数</th></tr></thead><tbody>${table.join("")}</tbody></table>`;
}
byId("benchmark").addEventListener("click", event => {
  const button = event.target.closest("[data-channel]");
  if (button) {
    byId("channel").value = button.dataset.channel;
    renderDashboard();
    byId("channel").focus({ preventScroll: true });
    document.querySelector(".dash-nav").scrollIntoView({ block: "start" });
  }
});

function drawing(canvas) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr,dpr);
  return {ctx,w,h};
}

function trace(ctx, points, color, lineWidth, fill) {
  const line = new Path2D();
  points.forEach(([x, y], i) => i ? line.lineTo(x, y) : line.moveTo(x, y));
  if (fill) {
    const region = new Path2D(line);
    region.lineTo(points.at(-1)[0], fill.bottom);
    region.lineTo(points[0][0], fill.bottom);
    region.closePath();
    ctx.fillStyle = fill.paint;
    ctx.fill(region);
  }
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke(line);
}

function drawTrend() {
  const surface = drawing(byId("trend"));
  if (!surface) return;
  const {ctx, w, h} = surface;
  const low = Math.max(0, Math.floor((Math.min(...trendSeries) - .045) * 10) / 10);
  const high = Math.min(1, Math.ceil((Math.max(...trendSeries) + .045) * 10) / 10);
  const layout = trendSeries.map((n, i) => [40 + i * (w - 61) / (trendSeries.length-1), h - 27 - (h - 42) * (n - low) / (high - low)]);
  ctx.font = "11px Arial, sans-serif";
  ctx.fillStyle = "#98abc2";
  for (let i = 0; i <= 4; i++) {
    const y = h - 27 - (h - 42) * i / 4;
    const value = (low + (high - low) * i / 4) * 100;
    ctx.fillText(`${+value.toFixed(1)}%`, 0, y+3);
    trace(ctx,[[37,y],[w-8,y]],"#223044",1);
  }
  ctx.textAlign = "center";
  const fill = ctx.createLinearGradient(0,0,0,h);
  fill.addColorStop(0,"#50e4d260");
  fill.addColorStop(1,"#50e4d200");
  trace(ctx,layout,"#64e6db",2.5,{paint:fill,bottom:h-27});
  ctx.fillStyle = "#a7bbd5";
  const layer = byId("trend-points");
  layer.replaceChildren();
  const tip = byId("point-tip");
  tip.hidden = true;
  const interval = w < 375 && layout.length > 5 ? 2 : 1;
  layout.forEach(([x,y], i) => {
    if (i === layout.length-1 || (i % interval === 0 && i <= layout.length - 1 - interval)) {
      ctx.fillText(shortDate(activeWeeks[i]),x,h-6);
    }
    const button = document.createElement("button");
    const title = `${activeWeeks[i]} 当周 · ${metricNames[byId("trend-metric").value]} ${pct(trendSeries[i])}`;
    button.setAttribute("aria-label",title);
    button.style.left = x + "px";
    button.style.top = y + "px";
    function showTip() {
      tip.textContent = title;
      tip.hidden = false;
      tip.style.left = Math.max(0,Math.min(x - tip.offsetWidth/2, w - tip.offsetWidth)) + "px";
      tip.style.top = (y < 48 ? y + 17 : y - 42) + "px";
    }
    button.addEventListener("pointerenter",showTip);
    button.addEventListener("focus",showTip);
    button.addEventListener("click",showTip);
    button.addEventListener("blur",() => tip.hidden = true);
    button.addEventListener("pointerleave",() => tip.hidden = true);
    layer.append(button);
  });
}

function drawPreview(canvas) {
  const surface = drawing(canvas);
  if (!surface) return;
  const {ctx,w,h} = surface;
  const key = canvas.dataset.chart;
  const ink = getComputedStyle(canvas).getPropertyValue("--tone").trim();
  const color = ctx.createLinearGradient(0,0,w,h);
  color.addColorStop(0,ink);
  color.addColorStop(1,ink+"26");
  const centerX = w * .51;
  const centerY = h * .5;
  const radius = Math.min(h * .396, w * .38);
  if (key === "rfm" || key === "market") {
    const shares = key === "rfm" ? rfmData.segments.map(row => row.sales / rfmData.meta.sales) : [.695, .305];
    const palette = [ink, "#41bfe0", "#577fe2", "#8c88ea", "#859cbe", "#95b7db", "#bcdae9", "#528c96"];
    let angle = -Math.PI * .65;
    shares.forEach((share, i) => {
      const end = angle + share * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(centerX,centerY,radius,angle + .022, end - .022);
      ctx.strokeStyle = key === "market" && i === 1 ? "#855d59" : palette[i];
      ctx.lineWidth = radius * .29;
      ctx.stroke();
      angle = end;
    });
    for (let i=0;i<74;i++) {
      const t = i / 74 * Math.PI * 2;
      const point = r => [centerX + Math.cos(t) * radius * r, centerY + Math.sin(t) * radius * r];
      trace(ctx,[point(.62),point(.73)],ink+"90",1);
    }
    ctx.textAlign = "center";
    ctx.fillStyle = ink;
    ctx.font = "600 13px Consolas, monospace";
    ctx.fillText(key === "rfm" ? "RFM" : "SEM", centerX,centerY+4);
    return;
  }
  if (key === "survey") {
    const r = Math.min(w / 11, h / 10.6);
    for(let i=0;i<100;i++) {
      const x = centerX + (i % 10 - 4.5) * r;
      const y = centerY + (Math.floor(i/10) - 4.5) * r;
      ctx.beginPath();
      ctx.arc(x,y,r * .31,0,2*Math.PI);
      ctx.fillStyle = i < 94 ? ink : "#41505c";
      ctx.fill();
    }
    return;
  }
  if (key === "carbon") {
    const xs = i => w * (.05 + i * .1);
    const project = (n, i) => [xs(i), h * (.5 - (n - 61.4) / 13)];
    const bandPath = new Path2D();
    carbonForecast.forEach((row,i) => bandPath.lineTo(...project(row[1],i)));
    for(let i=9;i>=0;i--) bandPath.lineTo(...project(carbonForecast[i][2],i));
    bandPath.closePath();
    ctx.fillStyle=color;
    ctx.fill(bandPath);
    trace(ctx,carbonForecast.map((r,i)=>project(r[0],i)), "#f7f4ff", 2);
    return;
  }
  if (key === "growth") {
    byChannel.forEach((channel, i) => {
      const values = growthData.filter(row => row.channel === channel).map(row=>rates(row).activation);
      const coords = values.map((v,j) => [5+(w-10)*j/7,h*(1-v)]);
      trace(ctx, coords, [ink,"#a0a7ff","#7098da"][i],2);
      const last = coords.at(-1);
      ctx.beginPath();
      ctx.arc(last[0],last[1],3,0,2*Math.PI);
      ctx.fillStyle = ink;
      ctx.fill();
    });
    return;
  }
  const values = { city: modelResults.city["R²"], water: water.qiyi[1].map(row => row[1]), flood: modelResults.flood.MAE, phos: modelResults.phos.RMSE }[key];
  const best = key === "city" ? Math.max(...values) : Math.min(...values);
  const step = w * .88 / values.length;
  for (let i=0;i<4;i++) {
    const y = h * (.85 - .22*i);
    trace(ctx,[[w*.02,y],[w*.98,y]],ink+"28",.7);
  }
  values.forEach((value,i) => {
    const size = .68 * h * value / Math.max(...values);
    const x = w*.06 + step*(i+.19);
    const y = h*.85 - size;
    const fill = ctx.createLinearGradient(x,y,x,h*.85);
    fill.addColorStop(0, value===best ? ink : ink+"98");
    fill.addColorStop(1,ink+"1c");
    ctx.fillStyle = fill;
    ctx.fillRect(x,y,step*.62,size);
    trace(ctx,[[x,y],[x+step*.62,y]],value === best ? "#f0faff" : ink,2);
  });
}

renderDashboard();
renderWater();
new ResizeObserver(drawTrend).observe(byId("trend"));
const thumbnails = new ResizeObserver(entries => entries.forEach(entry => drawPreview(entry.target)));
document.querySelectorAll("canvas[data-chart]").forEach(canvas => thumbnails.observe(canvas));
const menu = document.querySelector(".menu");
const header = document.querySelector(".site-header");
const navLinks = Array.from(header.querySelectorAll("nav a"));
function toggleMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  menu.setAttribute("aria-label", open ? "收起导航" : "展开导航");
  header.classList.toggle("menu-open", open);
}
menu.addEventListener("click", () => toggleMenu(!header.classList.contains("menu-open")));
header.querySelectorAll("a").forEach(link => link.addEventListener("click", () => toggleMenu(false)));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && header.classList.contains("menu-open")) {
    toggleMenu(false);
    menu.focus();
  }
});
document.addEventListener("click", event => { if (!header.contains(event.target)) toggleMenu(false); });
function markSection() {
  const nearBottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 8;
  const active = nearBottom ? navLinks.at(-1) : navLinks.filter(link => document.querySelector(link.hash).getBoundingClientRect().top < 145).at(-1);
  navLinks.forEach(link => {
    if (link === active) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}
window.addEventListener("scroll", markSection, {passive:true});
markSection();
