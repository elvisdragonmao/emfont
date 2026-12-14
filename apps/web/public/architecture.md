# emfont 服務架構與資料流

正式版由 emfont.com 的 Cloudflare Worker 提供網站、API 和字型。D1 保存帳號、目錄與發布狀態，R2 保存原始檔與產物，VM 上的 Rust Runner 預先轉換字型。原型與舊字型服務有各自的部署，繼續使用原網址。

## 01　服務總覽

```mermaid
flowchart TB
  visitor["讀者與創作者"] -->|瀏覽、投稿| edge["emfont.com · Cloudflare"]
  staff["管理員"] -->|審查、設定| edge
  external["使用 emfont 的外部網站"] -->|CSS、SDK、WOFF2| edge
  edge --> assets["Static Assets · 首頁、文件、文章、後台介面"]
  edge --> api["Worker · React Router SSR 與 Hono API"]
  api <-->|帳號、目錄、公開版本與任務| db[("D1")]
  api <-->|原始檔、圖片與產物| r2[("R2")]
  vm["VM · Rust Runner"] <-->|HTTP · 領件、下載、上傳、回報| api
  api <-->|帳號綁定、Release 事件與定期核對| gh["GitHub App"]
  api -->|登入驗證碼| mail["Mailtrap"]
  api -->|新作品、換圖與系統錯誤| hook["Discord Webhook"]
```

首頁、文件與文章預先產生，動態頁由 React Router 渲染。管理介面由靜態資產提供，資料與操作則由 API 驗證管理員權限。既有 `font.emtech.cc` 仍提供舊字型服務。

## 02　帳號與權限

```mermaid
sequenceDiagram
  participant U as 使用者
  participant W as Worker
  participant D as D1
  participant M as Mailtrap
  participant G as GitHub App
  alt Email 驗證碼
    U->>W: 申請驗證碼
    W->>D: 保存驗證資訊與有效期限
    W->>M: 寄出驗證碼
    M-->>U: 驗證信
    U->>W: 提交驗證碼
  else 已登記的 Passkey
    U->>W: 取得 WebAuthn 挑戰
    U->>W: 用裝置簽署並提交回應
  end
  W->>D: 驗證並建立工作階段
  opt 已登入後新增 Passkey
    U->>W: 以 WebAuthn 註冊憑證
    W->>D: 保存公開金鑰
  end
  opt 綁定 GitHub 供字型投稿
    U->>G: 授權連結帳號
    G-->>W: OAuth 回呼
    W->>D: 保存帳號綁定
    U->>G: 安裝 App 並授權選定的公開儲存庫
    G-->>W: 回傳安裝資訊
    W->>D: 核對本人安裝並保存關聯
  end
```

會員能投稿作品、提交字型和申請作者認領。管理員才能進入管理 API。首次以 Email 驗證身份後可新增 Passkey。投稿時可選本人擁有且已授權 GitHub App 的公開儲存庫。帳號登入使用 Email 驗證碼或 Passkey。頭像預設使用 Gravatar，自訂頭像存放於 R2。

## 03　字型投稿、轉換與發版

```mermaid
flowchart TB
  manual["手動上傳 TTF 或 OTF"] --> review["Worker · 儲存待審版本"]
  first["選擇已安裝 App 的本人公開儲存庫"] -->|最新正式 Release| choose["選一份 TTF 或 OTF，可從 ZIP 取出"]
  choose --> review
  event["已選擇自動更新"] -->|Release Webhook 或每 12 小時核對| check["Worker · 比對新版與已發布版"]
  check -->|授權、字集或樣式有風險| review
  check -->|通過檢查| queue["D1 · 排入轉換佇列"]
  review -->|管理員核准| queue
  queue --> api["Worker · 核發租約、核對產物"]
  api <-->|原始檔、規則、產物| store[("R2")]
  api <-->|領件、下載、上傳與回報| runner["Rust Runner · 分包與 WOFF2 壓縮"]
  api -->|完整產物就緒| published["D1 · 切換公開版本"]
  api -->|轉換或驗證失敗| prior["繼續提供已發布版本"]
```

首次投稿須經管理員審核。可選最新正式 Release 的 TTF 或 OTF 附件，也可從 ZIP 選一份 TTF 或 OTF。附件與解出的字檔各以 32 MiB 為上限。

選擇自動更新後，Release Webhook 會觸發檢查，排程每 12 小時核對一次。Worker 比對新版與已發布版本的內嵌授權和著作權、字型名稱、樣式、原有字集及排版資料。通過的新版自動排入轉換佇列，有風險的版本交由管理員審核。來源無法核對、審查未完成或轉換失敗時，繼續提供已發布版本。

Runner 的原始檔下載與產物上傳都走 Worker API，由 Worker 存取 R2。

## 04　靜態字型與動態載入

```mermaid
flowchart TD
  client["外部網站或服務狀態測試"] --> mode{"載入方式"}
  mode -->|靜態 CSS| range["瀏覽器按照 unicode-range 選包"]
  mode -->|動態 SDK| select["POST /g/字型 · Worker 選取現有分包"]
  select <-->|公開版本與字型索引| data[("D1、R2")]
  range --> load["瀏覽器載入已發布的 WOFF2"]
  select -->|傳回 WOFF2 位置| load
  load --> cache["Cloudflare 快取"]
  cache -->|未命中時由 Worker 取檔| r2[("R2 · WOFF2")]
```

靜態與動態模式共用預先生成的分包。動態模式按需選包，首批版本未提供逐頁重切功能。Runner 暫時離線時，已發布的 CSS 和字包仍可載入。服務狀態頁能分別重測靜態和動態路徑。

## 05　作品審查與 Discord 通知

```mermaid
flowchart TD
  upload["發佈作品或更換單張圖片"] --> api["Worker · 驗證圖片與投稿資料"]
  api --> store[("R2 · 圖片")]
  api --> db[("D1 · 作品、標記、審查")]
  db -->|發佈後可見| gallery["探索、字型詳情、我的作品"]
  db -->|待審作品與標記位置| admin["管理員審查"]
  admin -->|確認、要求補件或下架| db
  api -->|新作品或換圖| event["Worker · 通知佇列"]
  error["Worker 與 Runner 錯誤摘要"] --> event
  event -->|已設定 Webhook| discord["Discord · 新作品審核 Webhook"]
```

設計作品發佈後可見，由管理員事後確認、要求補件或下架。字型投稿與作者認領走另外的審核流程。通知由 Worker 發送，設定 Discord Webhook 後才會傳送。通知失敗不會阻塞作品發佈。

## 06　工具與維運

```mermaid
flowchart LR
  user["整頁預覽"] -->|網址| analyze["Worker · 網頁分析"]
  analyze -->|無協定先 HTTPS，失敗再 HTTP| page["公開 HTML 與外部 CSS"]
  page --> preview["隔離預覽 · 顯示頁面並試換字型"]
  admin["系統管理"] <-->|使用者、審查與工作狀態| api["Worker · 管理 API"]
  api <--> db[("D1")]
  runner["Rust Runner"] -->|租約、心跳及錯誤| api
  status["服務狀態"] -->|實測靜態與動態載入| api
```

整頁預覽在 Worker 讀取公開 HTML 與外部樣式，前端以隔離預覽顯示結果。管理頁從 Worker 讀取 Runner 的工作狀態與心跳。

## 正式版試營運

- 首批提供源樣黑體 400 與辰宇落雁體 100。其餘字型待首批流程驗收後分批上架。
- Email 驗證碼、GitHub App 投稿與更新、Discord 通知分別取決於正式站的 Mailtrap、GitHub App 和 Discord 設定。
