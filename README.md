# emfont

讓好字型，走進更多人的故事。

[預覽首頁](https://emfont-prototype.elvismao.workers.dev/) · [探索字型](https://emfont-prototype.elvismao.workers.dev/fonts) · [兩套字的比較](https://emfont-prototype.elvismao.workers.dev/tools/compare?ids=NotoSansTC,GenYoGothicTW) · [文件](https://emfont-prototype.elvismao.workers.dev/docs) · [規格](SPEC.md)

預覽站獨立部署，設定為不收錄。首頁使用 Three.js，沒有 WebGL 時顯示同一組鏡頭的靜幀。咖啡館與作品是虛構案例。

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

- `/admin` 在作品圖上查看字型標記。Go 會記錄已審查，退回補件則要先填寫原因。
- `/admin/fonts` 提供搜尋、表格與個別設定。資料儲存在本機，直接影響瀏覽字型的篩選與詳情。
- `/admin/users` 管理範例角色與停用狀態。這裡的角色只供操作展示，不能取代伺服器授權。
- `/admin/console` 查看使用者及稿件統計、缺字回報和模擬轉檔工作。圖片 Webhook 預設關閉，啟用後在相同瀏覽器直接發出 HTTPS JSON POST，接收端需支援 CORS。設定保存在 localStorage，請勿使用正式環境的私密網址。
- 事件包含 `event`、`time`、`kind`。測試為 `webhook.test`，新圖片為 `image.uploaded`。作品事件另外包含 `id`、`title`、`font` 和 `url`。不附圖檔，通知失敗不影響發佈。

## 架構

| 位置             | 工作                                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| apps/web         | React Router Framework Mode。依功能拆分首頁、找字、工具、案例、閱讀與帳號。Tailwind CSS、Phosphor、TanStack Query 與 Zustand |
| apps/admin       | 以 React 與 Vite 獨立建置的 SPA。各入口由 Static Assets 直接供應相同的殼，瀏覽器接手路由                                     |
| apps/api         | 同一個 Worker 使用 Hono 提供健康檢查，靜態資源未命中時交給 React Router 產生 HTML 和頁面資訊                                 |
| packages/ui      | 主站與後台共用的連結、標題、列表、對話框、複製按鈕、色彩與動態設定，不另外發套件                                             |
| packages/catalog | 字型、作者、案例、字重與原型狀態。與字檔一起更新                                                                             |
| packages/db      | Drizzle D1 schema、SQL migrations、轉換任務型別                                                                              |

首頁、目錄、工具、文章、更新公告和文件在建置時預先產生。字型和作者詳情等動態網址可直接請求 SSR，頁面載入後使用 CSR 與 View Transitions。文件沿用同網域的 `/docs`，公告在 `/blog/first`。不需要另一個內容框架或額外的網域。SSR 不讀取會員資料，不處理字型轉換。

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
