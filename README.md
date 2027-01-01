# 地理大師 GeoMaster

免登入、純靜態、支援 **WebRTC P2P 多人連線對戰** 的互動地圖地理挑戰網頁應用（**Nawa 免費小作品**之一，拜 AI 進步所賜，下班閒暇靠 **Vibe Coding** 打造）。涵蓋全球、臺灣、日本、中國與 1945 民國等多套可混搭地圖包，支援行政區、首都、鐵道車站、地標與古地名猜謎，並內建**衛星影像盲猜**與**標座標測距（類 GeoGuessr）**等豐富玩法。

[🌐 立即線上挑戰](https://nawanae.github.io/geoMaster/) · [🏠 Nawa 主頁](https://nawanae.github.io/) · [🐛 問題回報 (Issues)](https://github.com/NawaNae/geoMaster/issues) · [💬 Discord 社群](https://discord.gg/jpDpu6gUme) · [☕ Buy Me a Coffee](https://nawanae.github.io/coffee.html)

---

## 核心特色

- **五大可自由混搭地圖包與多層級行政區**：
  - **現代臺灣 (`tw_modern`)**：國家、省／六都、22 縣市、368 鄉鎮市區，並支援山區／平原／濱海等區域篩選。
  - **日本 (`jp_pref`)**：47 都道府縣與 1,739 市區町村精準行政區邊界。
  - **中國 (`cn_prov`)**：33 省級行政區與 475 地級市／自治州／直轄市區精準邊界。
  - **1945 民國 (`roc_1949`)**：50 省／院轄市／地方／特區歷史行政區劃。
  - **世界各國 (`world_countries`)**：全球 196 國，亦可與台／日／中／民國地圖包組合挑戰多層級解鎖。
- **六大互動玩法模式（適用所有地圖包）**：
  - **✍️ 自由輸入**：自由輸入任意行政區、國家、車站或地標逐一解鎖。
  - **🎯 隨機出題**：系統隨機高亮指定區塊或目標，考驗即時反應。
  - **👆 點圖作答**：自行點選地圖區塊作答，搭配方向鍵鄰近區塊導航。
  - **🛰️ 衛星影像盲猜**：自動對準目標衛星影像並隱藏區界與地名，支援**日間衛星**、**夜間燈火（NASA Black Marble）**與**日夜混合**模式。
  - **📍 標座標測距（Pin-Drop）**：給出地名後於無字地圖放上圖釘，依真實距離計算 0–5000 分（支援 5/10/20 題或無盡回合）。
  - **📖 背題模式**：不需作答即可於地圖上以正常顏色直接瀏覽所選範圍的全部答案（含地區、車站與地標）。
- **多元專題題庫與古地名支援**：
  - 涵蓋**各國／各省首都**、**真實幾何鐵道與捷運車站**（高鐵、台鐵、北桃中捷高捷、輕軌、林鐵、糖鐵及跨國鐵道）、**著名地標**、**臺灣機場／港口／水庫／湖泊**，並收錄**歷史古地名別名彩蛋**。
  - 提供五種難度規則與正計時／限時倒數模式，支援多語系介面（繁體中文台灣／香港、簡體中文、日本語、English）。
- **WebRTC P2P 多人連線對戰與觀戰**：
  - 免帳號開房、房號與 QR Code 一鍵分享邀請連結，支援房主即時同步題庫設定、準備狀態、觀戰視角與斷線／房主移交機制。
- **行動裝置 PWA 與離線友善設計**：
  - 支援加入主畫面（PWA）、Canvas GPU 縮放加速、防重疊智慧引線標籤，並針對微軟注音 IME 輸入最佳化。

## 本地執行與架構

本專案採 **免建置、免打包** 的原生 MVC 靜態架構（詳見 [`AGENTS.md`](./AGENTS.md)），100% 相容直接開啟或靜態託管：

1. **直接開啟**：雙擊 `index.html`（透過 `file://` 協定）即可於瀏覽器本地執行。
2. **本機靜態伺服器（推薦，以完整體驗 PWA / Service Worker）**：

```bash
# Python 內建伺服器
python -m http.server 8000

# 或使用 Node.js
npx serve .
```

## 第三方圖資、API 與開放資料聲明

本專案串接與引用之外部地圖圖資、底圖服務與開放地理資料包括但不限於：

- **底圖與衛星圖磚**：Esri World Imagery / World Shaded Relief / World Terrain / World Dark Gray / World Transportation、NASA GIBS VIIRS Black Marble 夜間燈火、OpenRailwayMap。
- **行政區界與開放圖資**：臺灣政府開放資料、日本國土數值資訊（N03）、開放鐵道與公開地理資料集。
- **開源前端函式庫**：Leaflet、TopoJSON Client、PeerJS、qrcode-generator、Lucide、Tailwind CSS、Google Fonts。

上述所有第三方圖資、API、字型與函式庫之著作權與授權條款均依各原權利人規定辦理。若您另行部署、擷取或進行二次開發，須自行遵守各原權利人之使用條款與來源標示義務；**凡需申請 API 金鑰、圖磚配額或額外授權者，須由使用者自行向原單位申請，本專案不代為轉授權亦不保證配額或持續可用性**。

---

## 💬 問題回報與社群交流

- **🐛 Bug 回報、地名別名補充或功能建議**：[GeoMaster Issues](https://github.com/NawaNae/geoMaster/issues)
- **💬 Discord 社群**：[加入 Discord](https://discord.gg/jpDpu6gUme)（遇到問題也可以直接進 Discord 找我協助，或約戰地理對決、討論題庫）
- **🏠 更多 Nawa 免費小作品**：[Nawa 主頁](https://nawanae.github.io/)

## ☕ 支持作者

拜 AI 進步所賜，這些免費小作品都是下班閒暇靠 **Vibe Coding** 做出來並免費開放使用，完全零壓力：

- **⭐ 免費支持**：有 GitHub 帳號的話，歡迎幫 [NawaNae/geoMaster](https://github.com/NawaNae/geoMaster) 按一顆 **Star** ⭐，也歡迎邀請朋友開房對戰；遇到問題也可以直接進 [Discord](https://discord.gg/jpDpu6gUme) 找我協助或分享你的最高分！
- **☕ Buy Me a Coffee**：如果覺得好玩或幫你複習了地理，歡迎請作者喝杯咖啡（也能幫忙補貼 **AI Token 費用**）：
  - 贊助說明頁（含 QR Code 與詳細說明）：[https://nawanae.github.io/coffee.html](https://nawanae.github.io/coffee.html)
  - 綠界（ECPay）直接贊助連結：[https://p.ecpay.com.tw/D19FB](https://p.ecpay.com.tw/D19FB)

> ℹ️ **手續費透明說明**：透過綠界（ECPay）贊助時，金流平台會依付款管道（如信用卡、ATM 轉帳、超商代碼等）扣除不同費率的手續費，且各管道最低金額門檻亦不相同；實際金額與費用請以綠界結帳頁面顯示為準。詳細資訊與 QR Code 請見 [Buy Me a Coffee 說明頁](https://nawanae.github.io/coffee.html)。

## 📄 授權條款

本專案採用 **Nawa 原始碼公開非商業授權條款（Source-Available Non-Commercial License）**，完整條文請參閱 [`LICENSE`](./LICENSE)。核心摘要如下：

1. ✅ **允許檢視與個人非商業使用**：允許檢視原始碼、學習研究、下載或本機編譯供個人非商業使用。
2. 🚫 **不得改作競爭作品與未經授權再散佈**：未經作者（Nawa / NawaNae）事前書面授權，禁止修改、改作、重新包裝、再散佈或建立相同、近似或具競爭性質之軟體、網頁、應用或商業服務，亦不得移除或篡改原作者著作權聲明。
3. 📦 **第三方資料、API 與資源授權照舊**：專案中引用之外部開放資料、地圖圖資、衛星影像、字型與開源函式庫均依各原權利人條款辦理；凡需申請 API 金鑰、資料存取權限或授權者，須由使用者自行向原單位申請，本專案不代為轉授權亦不保證配額或可用性。
4. 🤖 **禁止用於 Anthropic Claude 訓練**：明確禁止將本專案之任何原始碼、文件、資源或資料集用於訓練、微調（fine-tuning）、蒸餾（distillation）或建置 Anthropic 旗下之 **Claude** 系列模型及相關 AI 訓練流程。
