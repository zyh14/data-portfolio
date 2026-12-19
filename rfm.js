"use strict";

const get = (id) => document.getElementById(id);
const formatter = new Intl.NumberFormat("zh-CN");
const pound = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const per = (num, den) => `${(100 * num / den).toFixed(1)}%`;
const { meta, segments, months } = rfmData;
const tactics = [
  ["维持购买频次", "试点专属权益与新品通知，控制促销强度。", "30 日购买率、增量利润、权益成本"],
  ["预防流失", "根据购买品类定向召回，并设置随机留出组。", "30 日增量召回率、补贴成本"],
  ["提升后续购买频次", "按上次购买品类推荐配套商品，在仅购一次的人群中单独验证二单引导。", "30 日复购率、推荐点击率"],
  ["限量召回高价值客户", "对近期未购客户小规模测试个性化优惠，设置利润护栏。", "增量复购人数、增量毛利、退款率"],
  ["提升单次购买金额", "测试组合装、关联商品和门槛券，监控转化变化。", "订单均额、连带率、每单贡献毛利"],
  ["测试轻量唤醒", "仅对响应可能较高的人群发送低成本提醒，减少重复触达。", "激活率、千人成本、退订率"],
  ["缩短复购间隔", "按首单和多单客户分组，测试订单后续推荐的触达时机。", "30 日复购率、退订率"],
  ["控制触达成本", "通过低成本渠道自动化触达，设置频控和退出规则。", "有效响应率、单客触达成本、退订率"],
];
const groupSales = segments.slice(0, 4).reduce((sum, segment) => sum + segment.sales, 0);
let selected = segments[0].segment;

get("rfm-share").textContent = per(groupSales, meta.sales);
get("rfm-source-time").textContent = `${meta.start} 至 ${meta.end} · 快照日 ${meta.snapshot}`;
get("rfm-kpis").innerHTML = [
  ["原始交易行", formatter.format(meta.source), `清洗保留 ${formatter.format(meta.clean)} 行`],
  ["可归因客户", formatter.format(meta.customers), "按客户 ID 去重"],
  ["去重发票", formatter.format(meta.orders), "正向商品交易"],
  ["购买总额", pound.format(meta.sales), "英镑 · 清洗口径"],
].map(([label, value, detail]) => `<div class="kpi"><span>${label}</span><strong>${value}</strong><small>${detail}</small></div>`).join("");

function renderSegments() {
  const sort = get("rfm-sort").value;
  get("rfm-segments").innerHTML = segments.slice().sort((a, b) => b[sort] - a[sort]).map((row) => {
    const sales = per(row.sales, meta.sales);
    const count = per(row.customers, meta.customers);
    return `<button class="segment" type="button" data-segment="${row.segment}" aria-pressed="${row.segment === selected}">
      <span class="segment-title">${row.name}<small>${sales} 金额 · ${count} 人数</small></span>
      <span class="segment-tracks" aria-hidden="true"><i style="width:${sales}"></i><i style="width:${count}"></i></span>
    </button>`;
  }).join("");
}

function showAction() {
  const index = segments.findIndex((row) => row.segment === selected);
  const row = segments[index];
  const [goal, action, measure] = tactics[index];
  get("rfm-action-title").textContent = row.name;
  const [r, f, m] = row.segment.split("");
  const profile = [r === "1" ? "近期购买" : "距上次购买较久", f === "1" ? "高频" : "低频", m === "1" ? "高消费" : "低消费"];
  get("rfm-action-content").innerHTML = `
    <p class="segment-tags">${profile.join("　·　")}</p>
    <dl class="rfm-profile"><div><dt>人数</dt><dd>${formatter.format(row.customers)}</dd></div><div><dt>平均距上次购买</dt><dd>${row.days} 天</dd></div><div><dt>人均订单数</dt><dd>${row.frequency} 笔</dd></div><div><dt>人均累计购买额</dt><dd>${pound.format(row.perCustomer)}</dd></div></dl>
    <dl class="definitions"><dt>运营目标</dt><dd>${goal}</dd><dt>建议动作</dt><dd>${action}</dd><dt>验证指标</dt><dd>${measure}</dd></dl>`;
  get("rfm-segments").querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.segment === selected));
  });
}

get("rfm-segments").addEventListener("click", (event) => {
  const button = event.target.closest("[data-segment]");
  if (button) {
    selected = button.dataset.segment;
    showAction();
    if (window.matchMedia("(max-width: 799px)").matches) {
      document.querySelector(".rfm-action").scrollIntoView({ block:"nearest" });
    }
  }
});
get("rfm-sort").addEventListener("change", renderSegments);

const fullMonths = months.slice(1, -1);
get("rfm-months").innerHTML = fullMonths.map((row) => {
  const repeat = per(row.repeat_customers, row.active);
  return `<li><span>${repeat}</span><div class="month-track" aria-hidden="true"><i style="height:${repeat}"></i></div><small>${Number(row.month.slice(5))}月</small></li>`;
}).join("");
get("rfm-table").innerHTML = `<table><thead><tr><th scope="col">月份</th><th scope="col">购买客户</th><th scope="col">复购客户</th><th scope="col">复购客占比</th></tr></thead><tbody>${fullMonths.map((row) => `<tr><th scope="row">${row.month}</th><td>${row.active}</td><td>${row.repeat_customers}</td><td>${per(row.repeat_customers, row.active)}</td></tr>`).join("")}</tbody></table>`;
get("rfm-export").addEventListener("click", () => {
  const rows = [["客户分层", "客户数", "人数占比", "购买金额（英镑）", "购买金额占比", "平均距上次购买天数", "人均订单数", "人均累计购买金额（英镑）"]];
  segments.forEach((row) => rows.push([row.name, row.customers, per(row.customers, meta.customers), row.sales, per(row.sales, meta.sales), row.days, row.frequency, row.perCustomer]));
  saveCsv(rows, "RFM客户分层-汇总数据.csv");
});

function saveCsv(rows, fileName) {
  const csv = rows.map((row) => row.join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
renderSegments();
showAction();

const groupSize = segments.slice(0, 4).reduce((sum, row) => sum + row.customers, 0);
get("share-bars").innerHTML = [["客户人数", groupSize / meta.customers], ["购买金额", groupSales / meta.sales]]
  .map(([name, fraction]) => `<div><span>${name}</span><i><b style="width:${per(fraction, 1)}"></b></i><strong>${per(fraction, 1)}</strong></div>`).join("");

const cohorts = rfmData.cohorts;
const grid = get("cohort-grid");
const cohortModes = document.querySelectorAll("[data-mode]");
let cell = [10, 1];

function inspectCell(i, offset) {
  cell = [i, offset];
  const total = cohorts[i][0];
  const seen = cohorts[i][offset];
  const origin = months[i].month;
  const target = months[i + offset].month;
  get("cohort-detail").textContent = `${origin} 首购的 ${total} 人中，${seen} 人在 ${target} 再次购买，复购率为 ${per(seen, total)}。`;
  grid.querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.cell === cell.join(",")));
  });
}

function showCohort(mode) {
  const labels = cohorts.slice(1).map((_, i) => `<th scope="col">M${i + 1}</th>`).join("");
  const body = cohorts.map((values, i) => {
    const total = values[0];
    const cells = cohorts.slice(1).map((_, j) => {
      const offset = j + 1;
      if (offset >= values.length) return '<td class="future"></td>';
      const n = values[offset];
      const share = n / total;
      const title = `${months[i].month} 首购，M${offset} 复购 ${n} 人，${per(n, total)}`;
      return `<td><button data-cell="${i},${offset}" aria-label="${title}" title="${title}" style="--level:${Math.min(.86, .04 + share * 1.64)}">${mode === "ratio" ? per(n, total) : n}</button></td>`;
    }).join("");
    return `<tr><th scope="row">${months[i].month}</th><td>${total}</td>${cells}</tr>`;
  }).join("");
  grid.innerHTML = `<thead><tr><th scope="col">首购月</th><th scope="col">人数</th>${labels}</tr></thead><tbody>${body}</tbody>`;
  cohortModes.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.mode === mode)));
  inspectCell(...cell);
}

cohortModes.forEach((item) => item.addEventListener("click", () => showCohort(item.dataset.mode)));
for (const action of ["focusin", "click", "pointerover"]) {
  grid.addEventListener(action, (event) => {
    const button = event.target.closest("[data-cell]");
    if (button) inspectCell(...button.dataset.cell.split(",").map(Number));
  });
}
get("export-cohorts").addEventListener("click", () => {
  const rows = [["首次观测购买月", "该月首购人数", "距首购月数", "观察月份", "复购人数", "队列复购率"]];
  cohorts.forEach((values, i) => {
    values.forEach((n, k) => {
      if (k > 0) rows.push([months[i].month, values[0], k, months[i+k].month, n, per(n, values[0])]);
    });
  });
  saveCsv(rows, "电商客户队列复购.csv");
});
showCohort("ratio");
