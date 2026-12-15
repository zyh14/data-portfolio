"use strict";

const get = (id) => document.getElementById(id);
const formatter = new Intl.NumberFormat("zh-CN");
const pound = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const per = (num, den) => `${(100 * num / den).toFixed(1)}%`;
const { meta, segments, months } = rfmData;
const tactics = [
  ["维持购买频次", "试点专属权益与新品通知，控制促销强度。", "30 日购买率、增量利润、权益成本"],
  ["预防流失", "根据购买品类定向召回，并设置随机留出组。", "30 日增量召回率、补贴成本"],
  ["引导第二次购买", "在首购后发送相关商品或组合推荐，测试触达时机。", "首购后 30 日二单率、推荐点击率"],
  ["限量召回高价值客户", "对近期未购客户小规模测试个性化优惠，设置利润护栏。", "增量复购人数、增量毛利、退款率"],
  ["提升单次购买金额", "测试组合装、关联商品和门槛券，监控转化变化。", "订单均额、连带率、每单贡献毛利"],
  ["测试轻量唤醒", "仅对响应可能较高的人群发送低成本提醒，减少重复触达。", "激活率、千人成本、退订率"],
  ["缩短首次购买到复购的间隔", "提供订单后续推荐与新手提示，测试触达频率。", "7 日与 30 日二单率、退订率"],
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
  get("rfm-action-content").innerHTML = `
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
  const csv = rows.map((row) => row.join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "RFM客户分层-汇总数据.csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
});
renderSegments();
showAction();
