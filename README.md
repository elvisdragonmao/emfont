# emfont

讓好字型，走進更多人的故事。

[預覽首頁](https://emfont-prototype.elvismao.workers.dev/) · [探索字型](https://emfont-prototype.elvismao.workers.dev/fonts) · [兩套字的比較](https://emfont-prototype.elvismao.workers.dev/tools/compare?ids=NotoSansTC,GenYoGothicTW) · [文件](https://emfont-prototype.elvismao.workers.dev/docs) · [規格](SPEC.md)

預覽站獨立部署，設定為不收錄。首頁使用 Three.js，沒有 WebGL 時顯示同一組鏡頭的靜幀。咖啡館與作品是虛構案例。

## 服務架構與資料流

[靜態字型分包與發布規格](docs/font-packs.md) · [查看完整 Mermaid Markdown](apps/web/public/architecture.md) · [在預覽站切換六張圖](https://emfont-prototype.elvismao.workers.dev/#architecture)

下圖為上線規劃。預覽站的 D1、R2 已供連線檢查，VM Runner、Mailtrap 和 GitHub 版本同步尚待串接。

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

<details>
<summary>展開帳號、發版、字型載入、作品通知與維運流程</summary>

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

</details>

## 本機開發

使用 Node.js 24 或更新版本與 pnpm 10.30.1。只使用 pnpm，保留根目錄的 lockfile。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

開啟 <http://localhost:5198/>。開發時主站會代理 `/admin` 到 5199，請由主站進入，讓前後台共用同一個瀏覽器來源。需要啟用既有的提交前格式化設定時，執行 `pnpm hooks`。

```sh
pnpm typecheck
pnpm build
pnpm --filter @emfont/api exec wrangler d1 migrations apply emfont-prototype --local
pnpm --filter @emfont/api preview
```

在另一個終端機執行 `pnpm smoke` 檢查本機 8787 的 HTML、SEO 標籤、實際字表、404、後台入口和 Worker 綁定。也可使用 `pnpm smoke https://emfont-prototype.elvismao.workers.dev` 驗證部署。

## 先試這些路徑

- 從首頁直接進入字型目錄，或捲到咖啡館，點海報、菜單、公告和廁所指標。按 Esc 返回。咖啡機會連到字型載入文件。
- 用 ⌘K 或 Ctrl+K 搜尋「芫荽」。第一項會把這兩個字放到所有字型試排。選擇字型結果則進入該套字的字樣冊。比較頁可搜尋加入字型、分別調整字重並疊印整句。分享時預設排除試排原文。
- 收藏時可訪客登入或輸入 Email 取得 Gravatar 頭像。從「我的收藏」切換字型與設計作品，試開放和關閉分享。清單僅在目前瀏覽器的同一來源可見。
- 在 `/explore/submit` 選擇一張作品圖片，點選標記位置、選字型或待辨識，預覽後直接發佈。作品會立即出現在此瀏覽器的探索和相關字型頁。後台審查進度獨立記錄，要求補件時也不會隱藏作品。
- 在 /dashboard 新增與編輯字型專案，點選「查看」直接開啟 /fonts/:id。可記錄 GitHub Release 來源或手動指定字檔名稱。/dashboard/works 只列出投稿，書籤在探索頁的已收藏篩選。
- 在帳號設定重設本機資料。試排設定存在 sessionStorage，帳號、收藏、圖片、補件、版本與管理操作存在 localStorage。帳號共用一份本機資料，沒有真實身分驗證、角色隔離、跨裝置分享或對外發信。

## 團隊後台

- 在 `/login` 以範例帳號 `admin@example.com` 登入，從右上角頭像選單進入「管理後台」。一般會員看不到此選項。
- `/admin` 在作品圖上查看字型標記。Go 會記錄已審查，退回補件則要先填寫原因。
- `/admin/fonts` 提供搜尋、表格與個別設定。資料儲存在本機，直接影響瀏覽字型的篩選與詳情。
- `/admin/users` 切換會員與管理員或停用其他帳號。這裡的角色只供操作展示，不能取代伺服器授權。
- `/admin/console` 查看使用者及稿件統計、缺字回報和模擬轉檔工作。「新作品審核 Webhook」預設關閉。請使用測試頻道的 Discord Webhook 網址，設定會保存在 localStorage。舊版通用 Webhook 不會沿用。
- Discord 訊息以 embeds 呈現。作品附標題、字型和連結，系統錯誤附來源和摘要，同一頁面的相同錯誤在一分鐘內只會送出一次。不傳圖檔、原始例外或堆疊。通知失敗不影響發佈。

## 架構

| 位置             | 工作                                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| apps/web         | React Router Framework Mode。依功能拆分首頁、找字、工具、案例、閱讀與帳號。Tailwind CSS、Phosphor、TanStack Query 與 Zustand |
| apps/admin       | 以 React 與 Vite 獨立建置的 SPA。各入口由 Static Assets 直接供應相同的殼，瀏覽器接手路由                                     |
| apps/api         | 同一個 Worker 使用 Hono 提供健康檢查，靜態資源未命中時交給 React Router 產生 HTML 和頁面資訊                                 |
| packages/ui      | 主站與後台共用的連結、標題、列表、對話框、複製按鈕、色彩與動態設定，不另外發套件                                             |
| packages/catalog | 字型、作者、案例、字重與原型狀態。與字檔一起更新                                                                             |
| packages/db      | Drizzle D1 schema、SQL migrations、轉換任務型別                                                                              |

首頁、目錄、工具、文章、更新公告和文件在建置時預先產生。字型和作者詳情等動態網址可直接請求 SSR，頁面載入後使用 CSR 與 View Transitions。文件沿用同網域的 `/docs`，部落格文章寫在 `apps/web/app/features/guide/posts/<slug>.md`，在同層的 `content.ts` 登記標題、日期、分類、摘要與封面，建置時便會預先產生文章。只使用版本庫內已審閱的 Markdown，因為內文允許 HTML。首篇[字型分包研究筆記](apps/web/app/features/guide/posts/font-subsetting.md)也記錄了下一版的工作順序。不需要另一個內容框架或額外的網域。SSR 不讀取會員資料，不處理字型轉換。

目前只有 `/api/health` 和 `/api/ready` 提供運行檢查。後者確認可讀取 D1 字型表與 R2 物件資訊。沒有公開寫入介面。前端內容來自靜態資料與本機狀態，跟正式 emfont 服務分開。

### 探索與工具

- `/explore` 的作品牆以 AI 情境圖、CSS 排版和咖啡館插畫製作。預設留言與本機留言只在前端顯示。從作品可前往對應字型與 `/designer` 作者頁。另有 `/tree` 可依共同來源查看系列。
- `/tools` 保留字型比較與整頁預覽。`/tools/analyze` 以瀏覽器讀取可跨站存取的靜態網頁與樣式。預覽不執行網站腳本，顯示的是 CSS 字型清單，並非逐字的渲染紀錄。
- `/fonts/:id` 提供缺字檢查與回報、授權、語言涵蓋率與取得字型。語言篩選以展示檔對應常用字集的涵蓋率超過 90% 為準。日文另檢查平假名「あ」。
- 登入使用本機資料，不寄送 Mailtrap 信件。GitHub 綁定、儲存庫與發行標籤使用前端範例資料。正式串接時由 Worker 透過 OAuth 確認使用者身分，僅提供該帳號擁有的公開儲存庫，儲存前再次核對擁有者，從 Release 取得版本號。手動版本保留版本號和檔名。選取的字檔僅在目前分頁用於試排，重整後改用系統或範例字型。設計師的作品歸屬也是排版範例，串接時依發佈者 ID 查詢。

### 字型與樣張

- 目前包含 17 套字型的本機展示檔。為方便測試長列表，目錄重複顯示十輪。字型檔的授權與來源見各字型詳情及 `apps/web/public/type/*-OFL.txt`。程式授權見 LICENSE。
- 預設樣張先使用小型子集，其他試排字元可觸發對應完整展示檔下載。缺字依這批 WOFF2 的 Unicode cmap 檢查，沒有判斷組字、連字或變體序列。CSS 選單只列出展示字檔與現有服務共同提供的字重，複製的樣式連至既有 font.emtech.cc。
- packages/catalog/src/dates.json 記錄各個 WOFF2 字檔的 head.modified 日期。首頁的 30 MB 與 0.27 MB 是敘事示意。

### 整頁預覽的後端串接

下一階段將 /tools/analyze 的遠端讀取移到 Cloudflare Worker。前端只提交網址，由 Worker 取得公開 HTML 與外部樣式，再把結果交給前端的隔離預覽。沒有輸入協定時優先使用 HTTPS，失敗再嘗試 HTTP。明確指定的協定保持原樣。上線前應限制來源、重新導向、下載量與等待時間。

### 部署與後續轉換工作

預覽 Worker、D1 與 R2 都使用獨立資源。切換 Cloudflare 帳號時請設定 CLOUDFLARE_ACCOUNT_ID，並檢查 apps/api/wrangler.jsonc 的名稱與 D1 識別碼。變更預覽網域時在建置前設定 VITE_SITE_URL，不加尾端斜線。

```sh
pnpm --filter @emfont/db generate
pnpm --filter @emfont/api exec wrangler d1 migrations apply emfont-prototype --remote
pnpm run deploy
```

只有變更 schema 時需要產生與套用 migration。部署腳本不會自動改動資料表或正式路由。

未來要串接 VM 時，由 Worker 記錄待處理的版本與來源物件鍵。VM runner 領取工作，從 R2 取得原始檔，把產物寫入獨立版本路徑。驗證完成後才更新已發布版本指標，失敗重試仍保留前一版。目前只有資料結構和本機模擬，尚未建立佇列、派工、VM 通訊或正式發布流程。
