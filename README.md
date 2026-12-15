# 曾雨寒 · 数据分析作品集

应用统计学硕士在读，求职方向为数据分析和数据产品运营。主页包含渠道增长看板、真实案例及联系方式。

## 打开网页

双击 index.html 即可预览。看板筛选、模型比较和数据导出均可在本地使用。

## 发布到 GitHub Pages

1. 在自己的 GitHub 账号下创建公开仓库，例如 data-portfolio。
2. 将本文件所在目录的全部内容上传至仓库的 main 分支根目录，保留 analysis、data 及 .nojekyll。私人简历文件保存在上一层目录。
3. 在仓库 Settings → Pages 中将 Source 选为 Deploy from a branch，再选 main 和 /(root)，保存。
4. 发布完成后，以 Pages 设置显示的链接为准。仓库名为 data-portfolio 时，网址通常是 https://你的GitHub用户名.github.io/data-portfolio/。

[GitHub Pages 官方说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 数据与复算

- 增长看板基于 2025 年 7 月至 8 月的模拟事件，展示以低碳调研为灵感设计的运营分析。渠道、转化及留存数字均为模拟。
- 运行 python analysis/build_demo.py 可在 SQLite 中重建模拟事件，并以 funnel.sql 计算每周和各渠道的分子、分母，更新 data/growth.js。Python 3 标准库即可运行。
- 案例展示源自团队调研、建模竞赛和课程材料中的汇总结果与方法。页面注明来源及指标口径。

## 电商 RFM 分层

- rfm.html 展示八类客户分层和月度复购客占比。网站发布的是汇总统计。
- 数据来源为 Daqing Chen 的 [Online Retail II](https://doi.org/10.24432/C5CG6D)，取 Year 2010-2011 工作表。数据许可证为 CC BY 4.0。
- analysis/rfm_mysql.sql 为 MySQL 8.0 查询。复算网站汇总时先安装 openpyxl，然后运行 python analysis/build_rfm.py path/to/online_retail_II.xlsx，脚本使用 SQLite 并更新 data/rfm.js。
