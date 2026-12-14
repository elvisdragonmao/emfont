# 開發及部署手冊

## 本機完整環境

在專案根目錄執行，需 Node 24 與 pnpm 10.30.1。第一次建置前先安裝鎖檔內的依賴。下列命令用本機 D1 和 R2，不連正式資料庫。

```sh
pnpm install --frozen-lockfile
pnpm build:production
pnpm --filter @emfont/api exec wrangler d1 migrations apply emfont-production --local -c wrangler.production.jsonc
pnpm --filter @emfont/api exec wrangler dev --local -c wrangler.production.jsonc --ip 127.0.0.1 --port 8787 --var SITE_URL:http://localhost:8787
```

以 http://localhost:8787 開啟。新資料庫不包含任何字型、會員或管理員。要在本機測試轉換，將本機專用的 `RUNNER_TOKEN` 放在 `apps/api/.dev.vars`，並在 Runner 設定相同值與 `EMFONT_URL=http://127.0.0.1:8787`。用[來源工具](../scripts/pilot/README.md)取得兩份原檔，按 [Runner 操作說明](../apps/runner-service/README.md)匯入。不得將本機 Runner 指向正式 API。

## 正式站設定

| 設定                                                                | 位置與用途                                                                                          |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `VITE_SITE_URL`                                                     | 前端建置時使用。正式指令已指定 https://emfont.com。切勿在 VITE 變數放憑證。                         |
| `SITE_URL`                                                          | 正式 Worker 的網站與 WebAuthn 來源，須和瀏覽器網址一致。                                            |
| `DB`、`FILES`、`ASSETS`                                             | Wrangler 正式配置連接 emfont-production、emfont-production-assets 與 React Router 建置目錄。        |
| `RUNNER_TOKEN`                                                      | Worker Secret 與 VM 的 /opt/emfont-production/runner.env 必須一致。既有值已建立，輪替時先暫停領件。 |
| `EMFONT_URL`                                                        | VM 連線的正式 Worker origin，使用獨立 workers.dev 別名讓站點轉址不干擾領件。                        |
| `MAILTRAP_API_TOKEN`、`MAILTRAP_FROM_EMAIL`                         | Mailtrap Email Sending 寄件權限及已驗證網域的寄件地址。新會員收信驗證後才能建立 Passkey。           |
| `GITHUB_APP_ID`、`GITHUB_APP_CLIENT_ID`、`GITHUB_APP_CLIENT_SECRET` | GitHub App 識別碼與帳號授權。                                                                       |
| `GITHUB_APP_PRIVATE_KEY`                                            | Worker 用於簽署 App JWT 的 RSA 私鑰，須為完整 PKCS#8 PEM，保留換行。                                |
| `GITHUB_APP_WEBHOOK_SECRET`                                         | 與 GitHub App Webhook 設定一致，用於核對收到的原始請求。                                            |
| `DISCORD_WEBHOOK_URL`                                               | Discord 頻道 Webhook，供新作品、換圖與系統錯誤使用。未設定時略過發送。                              |

在 Cloudflare 的 **Workers & Pages → emfont-production → Settings → Variables and Secrets** 分別加入所需的 Secret。也可在根目錄執行下列指令，每次只輸入一個值，替換成表內對應名稱。請勿將值寫入提交、前端或聊天紀錄。

```sh
pnpm --filter @emfont/api exec wrangler secret put MAILTRAP_API_TOKEN -c wrangler.production.jsonc
```

第一次建立管理員前，先在正式網域完成 Email 驗證。在 D1 的 emfont-production 核對該帳號，再對該筆已驗證的 ID 執行 `UPDATE accounts SET role='admin' WHERE id=? AND active=1`。核對只更新一筆。之後從頭像進入後台管理角色。沒有預設帳號。

## GitHub App 維護

- 帳號綁定回呼為 `https://emfont.com/api/account/github/callback`。安裝後回到 `https://emfont.com/api/github/setup`，啟用 Redirect on update。關閉安裝時自動進行 OAuth、萬用字元與 Device Flow。
- Webhook 使用 `https://emfont.com/api/github/webhook`。Repository 的 Contents、Metadata 皆唯讀，訂閱 Release、Repository，另建議勾選 Installation target 以追蹤帳號改名。安裝及專案存取異動由 GitHub 預設發送。
- GitHub 下載的私鑰若以 `BEGIN RSA PRIVATE KEY` 開頭，請在本機轉成 PKCS#8 再交給 Worker。以下指令直接傳至 Wrangler，不會列印私鑰或寫入新的檔案。執行前將檔名改為實際路徑，輪替後先驗證能選取 Repository，再撤銷舊金鑰。

```sh
openssl pkcs8 -topk8 -nocrypt -in /path/to/github-app.pem | pnpm --filter @emfont/api exec wrangler secret put GITHUB_APP_PRIVATE_KEY -c wrangler.production.jsonc
```

只有本人擁有、已授權的公開 Repository 能作為自動來源。申請時選最新正式 Release 的單一 TTF 或 OTF，也可選 ZIP 內的一個字檔。附件及選取的字檔各限 32 MiB。ZIP 最多 2,048 個項目，支援 UTF-8 路徑、Stored 與 Deflate。Release 標籤直接當版本號，限 80 字元內，英數開頭，僅英數、句點、連字號與底線。

初次由管理員審查，核准後才開始追蹤。收到正式 Release 時，Worker 重新向 GitHub 查詢最新版本，依已核准的檔名與壓縮檔路徑匹配。每五分鐘的排程也會領取一筆到期工作，正常核對間隔為十二小時。授權和字集比對僅涵蓋檔案內的資料，上游網頁另行公布的條款仍需人工核對。

若版本沒更新，先在 GitHub 的 Recent deliveries 確認回應碼，再查 `font_submissions` 的 `github_current`、`auto_update`、`sync_status` 和 `github_next_check`。同一 delivery ID 會保留三十天去重。不要靠重送相同的成功事件強制更新。附件未就緒時會重試，無法確定來源時暫停，授權或字型資料異常時送審。舊版維持可用，確認來源後可從「我的字型」重新啟用。切換至手動版本、移除專案權限或解除帳號連結會停止既有來源的自動更新。

## 發布及回復

1. 確認 Git 工作區、目前 Cloudflare 帳號與 D1 備份。先檢查 CI，依序套用向後相容的 migration 和 Worker。正式站與預覽站共用本機建置輸出目錄，請勿平行建置。
2. 執行下列命令。驗證腳本只讀取已公開資料及選包 API。加 `--all` 會逐包下載核對 SHA-256。發布字型前，另核對上游授權、保留名稱和原始檔雜湊。
3. 若前端發布有誤，在 Cloudflare 的 emfont-production Deployments 回復上一個已驗證的版本。若單套字型發生問題，核對舊版任務為 ready 且所有舊 URL 可讀，才將該家族的 publishedVersion 條件更新回舊版，重測別名和靜態資產。保留舊檔，不直接覆蓋雜湊路徑。
4. 若必須回到舊站，先確認原有的 301 Page Rule 仍指向 `https://font.emtech.cc/$1` 且啟用，再移除 emfont-production 的 `emfont.com/*` 路由，逐一驗證首頁與子路徑。現行路由優先處理請求，下一次部署正式設定時會重新接手。既有 301 可能仍被瀏覽器快取。勿移除 DNS 或刪除資料庫。

```sh
pnpm --filter @emfont/api exec wrangler d1 migrations apply emfont-production --remote -c wrangler.production.jsonc
pnpm deploy:production
node scripts/verify-production.mjs https://emfont.com
```

[公開架構圖](../apps/web/public/architecture.md)保留未來流程。首批每套字型各發布一個靜態字重，`/g/:id` 及 SDK 選取現有字包。作者提交的其他家族通過審查與轉換後仍須更新公開目錄才能在前端列出。整批匯入須等站主驗收。
