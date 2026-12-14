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
  api <-->|帳號綁定、手動查詢最新 Release| gh["GitHub"]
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
  participant G as GitHub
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
    W->>D: 保存綁定資訊
  end
```

會員能投稿作品、提交字型和申請作者認領。管理員才能進入管理 API。首次以 Email 驗證身份後可新增 Passkey。GitHub 綁定用於選擇本人公開儲存庫，登入仍使用 Email 驗證碼或 Passkey。頭像預設使用 Gravatar，自訂頭像存放於 R2。

## 03　字型投稿、轉換與發版

```mermaid
sequenceDiagram
  participant A as 字型作者
  participant G as GitHub
  participant W as Worker
  participant D as D1
  participant R as R2
  participant V as VM Runner
  alt 手動上傳
    A->>W: 字型資料、版本號及 TTF 或 OTF
  else 已綁定 GitHub
    A->>W: 選擇本人的公開儲存庫
    W->>G: 按需查詢最新正式 Release
    A->>W: 選擇其中一份 TTF 或 OTF 附件並送審
    W->>G: 重新核對 Release 並取得附件
  end
  W->>R: 保存待審原始檔
  W->>D: 建立待審投稿
  W->>D: 管理員核准後建立轉換任務
  V->>W: 驗證身分並領件
  W->>D: 核發租約並記錄工作狀態
  V->>W: 以租約下載原始檔與分包規則
  W->>R: 取得原始檔與規則
  W-->>V: 傳回轉換所需檔案
  V->>V: 用 HarfBuzz 分包，預先壓縮 WOFF2
  V->>W: 續租並上傳分包、CSS 與索引
  W->>R: 核對後寫入產物
  W->>D: 完成任務後切換公開版本
```

GitHub 只在使用者選取儲存庫並提交時讀取最新正式 Release，僅接受可單獨下載的 TTF 或 OTF 附件。補件或拒絕的投稿不進入轉換佇列。Runner 的原始檔下載與產物上傳都走 Worker API，由 Worker 存取 R2。轉換失敗會重試或顯示失敗狀態，已發布的上一版可以繼續使用。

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
- Email 驗證碼、GitHub 綁定與 Discord 通知已接入 Worker 程式，正式站須分別設定 Mailtrap、GitHub OAuth 和 Discord 憑證後才能使用。
