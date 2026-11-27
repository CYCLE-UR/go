# 城際計畫｜都市交通規劃遊戲

一款以公車路線規劃為核心的都市交通模擬遊戲。同時規劃多條路線、編輯各線停靠站、班距與每線車輛數，模擬河岸新城的早晨尖峰，觀察乘客抵達率、通勤時間、滿載率與營運成本，並依關卡目標取得評分。

目前可在三條預設路線的路段中點新增停靠站，並依站點步行服務範圍和路線可達性估算合成需求區服務狀況。

**正式網站：** [https://cycle-ur.github.io/go/](https://cycle-ur.github.io/go/) · **GitHub：** [CYCLE-UR/go](https://github.com/CYCLE-UR/go)

## 本地預覽

請用本機 HTTP 伺服器預覽 `site/`，例如 `python -m http.server 4173 --directory site`，再開啟 `http://localhost:4173/`。網站使用 JavaScript 模組，直接以 `file://` 開啟不受支援。預覽不需安裝相依套件。

## GitHub Pages 部署

`.github/workflows/deploy.yml` 會在推送至 `main` 或手動觸發時，先檢查 JavaScript 語法和網站元素連結，再將 `site/` 發布到 GitHub Pages。可在本地執行 `node --check site/app.js` 與 `node scripts/verify-site.mjs`。Repository 的 Pages 已設定為使用 **GitHub Actions** 部署。

## 專案文件

- 遊戲願景與路線圖：[`knowledge/plan.md`](knowledge/plan.md)
- 開發經驗及適用範圍：[`knowledge/experience.md`](knowledge/experience.md)
- 玩法決策：[`knowledge/decision.md`](knowledge/decision.md)
- 網站原型：[`site/`](site/)
