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

function drawChart(canvas, series, labels = []) {
  const { width, height } = canvas.getBoundingClientRect();
  if (width < 1 || height < 1) return;

  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  context.scale(scale, scale);

  const detailed = labels.length > 0;
  const margin = detailed ? { left: 41, right: 20, top: 13, bottom: 26 } : { left: 3, right: 4, top: 10, bottom: 8 };
  const end = height - margin.bottom;
  const max = Math.max(0.2, Math.ceil(Math.max(...series) / 0.2) * 0.2);
  const x = (index) => margin.left + index * (width - margin.left - margin.right) / (series.length - 1);
  const y = (value) => end - value / max * (end - margin.top);

  context.font = "11px system-ui, sans-serif";
  context.strokeStyle = detailed ? "#e2ebe1" : "#ffffff21";
  context.fillStyle = "#53695f";
  for (let index = 0; index <= 4; index += 1) {
    const level = index * max / 4;
    context.beginPath();
    context.moveTo(margin.left, y(level));
    context.lineTo(width - margin.right, y(level));
    context.stroke();
    if (detailed) context.fillText(`${Math.round(level * 100)}%`, 1, y(level) + 4);
  }
  if (detailed) {
    context.textAlign = "center";
    const interval = width < 360 ? 2 : 1;
    labels.forEach((label, i) => {
      const last = labels.length - 1;
      if (i === last || (i % interval === 0 && i <= last - interval)) context.fillText(shortDate(label), x(i), height - 5);
    });
  }

  const path = new Path2D();
  series.forEach((value, index) => {
    if (index === 0) path.moveTo(x(index), y(value));
    else path.lineTo(x(index), y(value));
  });
  const area = new Path2D(path);
  area.lineTo(x(series.length - 1), end);
  area.lineTo(x(0), end);
  area.closePath();
  const fill = context.createLinearGradient(0, margin.top, 0, end);
  fill.addColorStop(0, detailed ? "#a6d6beaa" : "#c9ee8760");
  fill.addColorStop(1, detailed ? "#eaf5ed33" : "#c9ee8707");
  context.fillStyle = fill;
  context.fill(area);
  context.lineJoin = "round";
  context.lineWidth = 2.5;
  context.strokeStyle = detailed ? "#257557" : "#cbed99";
  context.stroke(path);

  context.fillStyle = detailed ? "#257557" : "#d7f6a6";
  series.forEach((value, index) => {
    context.beginPath();
    context.arc(x(index), y(value), 3, 0, 2 * Math.PI);
    context.fill();
  });
}

let activeWeeks;
let filtered;
let trendSeries;
const heroSeries = weeks.map((week) => rates(totals(growthData.filter((row) => row.week === week))).activation);
byId("hero-rate").textContent = pct(rates(totals(growthData)).activation);

function renderTrend() {
  const metric = byId("trend-metric").value;
  trendSeries = activeWeeks.map((week) => rates(totals(filtered.filter((row) => row.week === week)))[metric]);
  drawChart(byId("trend"), trendSeries, activeWeeks);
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
  renderTrend();
}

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
byId("open-metrics").addEventListener("click", () => byId("metrics-details").showModal());
document.querySelectorAll("[data-dialog]").forEach((button) => {
  button.addEventListener("click", () => byId(button.dataset.dialog).showModal());
});
document.querySelectorAll(".close").forEach((button) => {
  button.addEventListener("click", () => button.closest("dialog").close());
});
document.querySelectorAll("[data-category]").forEach((button, _, buttons) => {
  button.addEventListener("click", () => {
    buttons.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    document.querySelectorAll("[data-case]").forEach((card) => {
      card.hidden = button.dataset.category !== "all" && card.dataset.case !== button.dataset.category;
    });
  });
});

renderDashboard();
renderWater();
new ResizeObserver(() => drawChart(byId("hero-chart"), heroSeries)).observe(byId("hero-chart"));
new ResizeObserver(() => drawChart(byId("trend"), trendSeries, activeWeeks)).observe(byId("trend"));

const rfmHeroBars = document.querySelector(".art-bars-rfm");
const rfmTotalCustomers = byId("rfm-hero-number");
rfmTotalCustomers.textContent = number.format(rfmData.meta.customers);
const largestSegmentSales = Math.max(...rfmData.segments.map((segment) => segment.sales));
rfmData.segments.forEach((segment) => {
  const bar = document.createElement("i");
  bar.style.height = pct(segment.sales / largestSegmentSales);
  rfmHeroBars.append(bar);
});
