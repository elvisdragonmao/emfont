# emfont 服務架構與資料流

這份設計以一個 Cloudflare Worker 作為網站與 API 的共同入口。D1 保存可查詢的狀態，R2 保存檔案，虛擬機負責耗時的字型轉換。以下六張圖描述預計上線的流程。

## 01　服務總覽

```mermaid
flowchart TB
  visitor["讀者與創作者"] -->|瀏覽、投稿| site["React Router 網站"]
  staff["管理團隊"] -->|審查、設定| admin["React 管理後台"]
  client["使用字型的外部網站"] -->|CSS、JS、字型| edge["Cloudflare CDN"]
  site --> edge
  admin --> edge
  edge -->|靜態命中| assets["Static Assets · 首頁、文件、文章、後台"]
  edge -->|動態請求| api["Cloudflare Worker · Hono API + React Router SSR"]
  api <-->|Drizzle 查詢與交易| db[("D1 · 帳號、目錄、版本、任務")]
  api <-->|讀寫物件| r2[("R2 · 字檔、圖片、分包與索引")]
  api <-->|領取任務、心跳、回報| vm["VM Runner · 字型轉換"]
  vm <-->|指定任務的來源與產物| r2
  api <-->|帳號與版本同步| gh["GitHub OAuth / Releases"]
  api -->|驗證信與通知| mail["Mailtrap"]
  api -->|作品審核與系統錯誤| hook["Discord Webhook"]
  api -->|整頁預覽| remote["外部公開網頁"]
  site -->|預設頭像| gravatar["Gravatar"]
```

公開站保留同網域的 /docs、/blog、/status 和 /admin。首頁、文件與文章在建置時預先產生，字型和作者詳情走 SSR。瀏覽器接手互動與路由切換。API 沿用 /api，字型服務保留 font.emtech.cc 的對外路徑。

## 02　帳號、權限與外部服務

```mermaid
sequenceDiagram
  participant U as 使用者
  participant W as Worker
  participant D as D1
  participant M as Mailtrap
  participant G as GitHub
  participant R as R2
  U->>W: 輸入 Email 申請登入
  W->>D: 記錄驗證請求與期限
  W->>M: 要求寄出登入驗證碼
  M-->>U: 驗證信
  U->>W: 提交驗證碼
  W->>D: 驗證並建立登入狀態，讀取角色
  W-->>U: 回傳帳號與登入結果
  opt 綁定 GitHub
    U->>G: 授權連結帳號
    G-->>W: OAuth 回呼
    W->>G: 查詢帳號與可選儲存庫
    W->>D: 記錄綁定與專案來源
  end
  opt 自訂頭像
    U->>W: 選擇一張圖片
    W->>R: 儲存頭像
    W->>D: 更新頭像位置
  end
```

未設定自訂頭像時，瀏覽器向 Gravatar 要求預設頭像。收藏、清單、留言及作者認領由 Worker 依帳號讀寫 D1。會員都能上傳作品與字型。Worker 檢查帳號狀態與角色，只有管理員可使用後台。GitHub 星數使用公開的儲存庫資訊，和個人帳號綁定分開。

## 03　字型上傳、轉換與發版

```mermaid
sequenceDiagram
  participant A as 字型作者
  participant G as GitHub
  participant W as Worker
  participant D as D1
  participant R as R2
  participant V as VM Runner
  alt 手動更新
    A->>W: 字型資料、版本號與原始檔
  else 同步 GitHub Release
    G->>W: 發版事件或排程檢查
    W->>G: 核對來源並取得標籤與附件
  end
  W->>R: 保存版本化原始字檔
  W->>D: 新建 conversion_jobs，狀態 queued
  V->>W: 回報可用資源並領取任務
  W->>D: 原子取得工作，狀態 working
  W-->>V: 任務 ID、版本與指定物件位置
  V->>R: 讀取來源字檔
  V->>V: 驗證、切字、壓縮、建立字元索引
  V->>W: 心跳與工作進度
  W->>D: 更新進度、最近回報時間
  alt 轉換成功
    V->>R: 寫入版本目錄的 WOFF2、CSS 與索引
    V->>W: 回傳產物清單與檢查結果
    W->>R: 核對產物完整性
    W->>D: 標記 ready，符合發佈條件後切換公開版本
    W-->>A: 更新版本與字型詳情
  else 失敗或失去心跳
    W->>D: 記錄 failed、原因與嘗試次數
    W-->>A: 保留上一版，顯示重試選項
  end
```

D1 的任務表先作為佇列。每個字型與版本只建一筆任務。Runner 主動領取，Worker 維護租約並判斷是否重新排隊。原始檔與轉檔結果分開保存。只有經過驗證的版本可以更新公開指標，已快取的舊版本仍可使用。

## 04　靜態字型與動態載入

```mermaid
flowchart TD
  B["外部網站或服務狀態測試"] --> C{"載入方式"}
  C -->|靜態| CSS["GET /css/字型/字重.css"]
  CSS --> edge["CDN · 樣式與字型快取"]
  edge -->|回傳 CSS| browser["瀏覽器依 unicode-range 選擇分包"]
  browser -->|要求 WOFF2| edge
  edge -->|未命中| worker["字型 Worker 路由"]
  worker -->|查詢公開版本| db[("D1")]
  worker -->|取回 CSS、索引或字檔| store[("R2")]
  C -->|動態| JS["emfont.js 收集頁面用字"]
  JS -->|POST /g/字型| dyn["Worker · 比對版本、字重和字元索引"]
  dyn --> db
  dyn --> store
  dyn -->|已有分包| urls["回傳字型位置"]
  dyn -->|要求精確切字且未命中| job["切字任務 · VM Runner"]
  job -->|快取子集| store
  job -->|完成後| urls
  urls -->|FontFace 載入| edge
  edge -->|字型檔| view["瀏覽器顯示文字"]
```

一般瀏覽直接使用已發佈的分包。大量切字委派給 Runner，等待期間可先提供現有分包。快取鍵需區分字型、版本、字重、格式和字集。服務狀態頁量測目前瀏覽器的請求與字型載入時間，和長期監測的可用率分開。

## 05　作品審查與 Discord 通知

```mermaid
flowchart TD
  upload["發佈作品或更換單張圖片"] --> api["Worker · 驗證圖片與資料"]
  api -->|保存圖片| r2[("R2 · 圖片")]
  api -->|記錄圖片、作品與事件| d[("D1 · 作品、字型標記、審查與通知")]
  d -->|作品立即可見| gallery["探索、字型詳情、我的作品"]
  d -->|新作品或換圖| event["Worker · 通知工作"]
  errors["網站、Worker、VM Runner"] -->|系統錯誤摘要| event
  event -->|HTTPS POST| webhook["Discord · 新作品審核 Webhook"]
  webhook -->|回應結果| log["D1 · 送達紀錄與重試"]
  d -->|待審作品與標記座標| review["後台圖片網格"]
  review -->|Go| checked["只更新已審查狀態"]
  review -->|退回補件並確認原因| fix["紀錄補件原因，維持公開"]
  fix -->|通知作者| mail["Mailtrap / 站內通知"]
  mail -->|作者修正| upload
```

作品公開與審查分開。新作品發佈或換圖成功後，審核通知會送到 Discord。頭像和純文字修改不會觸發。系統錯誤只送出來源、時間與摘要到同一個頻道。通知失敗不阻塞公開。正式版以事件 ID 去重並限制重試次數。作者認領與字型版本沿用各自的審核條件。

## 06　工具、系統與維運

```mermaid
flowchart LR
  user["整頁預覽"] -->|輸入網址| W["Worker · 網頁分析"]
  W -->|優先 HTTPS| site["公開 HTML 與 CSS"]
  site -->|頁面與樣式| parse["解析字型與版面"]
  parse -->|不執行原站腳本| preview["隔離預覽與替換字型"]
  docs["文件"] -->|複製| clip["使用者剪貼簿"]
  docs -->|使用者選擇開啟| ai["ChatGPT、Claude、v0、Scira"]
  admin["系統管理"] --> api["Worker · 管理 API"]
  api <-->|使用者、角色、標籤、缺字回報| db[("D1")]
  api <-->|任務狀態、心跳與失敗原因| runner["VM Runner"]
  api <-->|檔案與產物檢查| files[("R2")]
  api -->|結果與統計| admin
  runner -->|轉檔錯誤| log["Worker · 記錄錯誤並通知 Discord"]
```

## 目前實作範圍

- 已部署的預覽站使用 Worker、React Router 和 Static Assets。D1、R2 已綁定，/api/ready 會檢查兩者。服務狀態頁直接測試現有 font.emtech.cc，頁尾向 GitHub 讀取星數。
- 帳號、作品、分類、使用者和審查紀錄存在目前瀏覽器。啟用 Discord Webhook 後，由此瀏覽器送出新作品審核、前後台頁面錯誤與字型載入測試失敗通知。正式版將由 Worker 保管網址及傳送通知，並接收 Worker 與 VM 的錯誤。系統頁的 Runner 和工作進度是模擬資料。
- 正式登入、Mailtrap、GitHub 同步、跨裝置資料、VM 派工、Worker 網頁分析和通知重試尚待串接。上述流程是實作規劃，沒有建立新的外部服務。
