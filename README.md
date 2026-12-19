# 曾雨寒 · 数据分析作品集

[浏览作品集](https://zyh14.github.io/data-portfolio/) · [电商复购分析](https://zyh14.github.io/data-portfolio/rfm.html) · [增长看板](https://zyh14.github.io/data-portfolio/#dashboard)

中国地质大学（武汉）应用统计学硕士在读，求职方向为数据分析与数据产品运营。作品集展示客户分层、渠道转化、问卷研究及预测模型评估。

## 电商客户价值与复购

- 对 541,910 行交易明细进行清洗，按发票和客户去重，最终纳入 4,314 名客户。936 名重要价值客户占人数的 21.7%，贡献了 64.5% 的正向购买金额。
- [队列热力图](https://zyh14.github.io/data-portfolio/rfm.html#cohort)按样本内首次购买月分组，观察后续每月复购情况。2011 年 11 月的购买者中，80.5% 此前买过。10 月首购客户中，23.8% 在 11 月再次购买。这两个比率的分母分别是当月购买者和上月首购者。
- 数据来自 Daqing Chen 的 [Online Retail II](https://doi.org/10.24432/C5CG6D)，取 Year 2010-2011 工作表。数据许可证为 CC BY 4.0。网站仅发布汇总数据，购买金额未抵扣退款。主页曲面按月份和小时聚合，使用 2011 年 1 月至 11 月的完整月份，标注来自实际分组值。
- [MySQL 查询](analysis/rfm_mysql.sql)包括 RFM 分位打分、复购客占比和首购队列分析。安装 openpyxl 后，运行 `python analysis/build_rfm.py path/to/online_retail_II.xlsx` 可用 Python 和 SQLite 复算并更新 data/rfm.js。

## 渠道增长与转化

以低碳调研为背景，使用模拟事件演示注册、激活和 D7 留存的分析过程。增长测算在固定访客数的假设下比较两步转化率的影响，实际收益需通过实验验证。

运行 `python analysis/build_demo.py` 可在 SQLite 中重建模拟事件，并用 [漏斗查询](analysis/funnel.sql)计算各周和各渠道的指标，更新 data/growth.js。

## 统计建模与用户研究

其余七个项目基于竞赛、调研和课程材料。项目详情包含数据来源、方法、结果及解读限制。可切换房价模型的评价指标，或调整水库和预测周期，比较不同模型的表现。

## 本地预览

下载并解压后打开 index.html，保持 analysis 和 data 两个文件夹的相对位置。交互图表、查询文件和 CSV 导出均可离线使用。
