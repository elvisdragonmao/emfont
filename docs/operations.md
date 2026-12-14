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

| 設定                                        | 位置與用途                                                                                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_SITE_URL`                             | 前端建置時使用。正式指令已指定 https://emfont.com。切勿在 VITE 變數放憑證。                                                                       |
| `SITE_URL`                                  | 正式 Worker 的網站與 WebAuthn 來源，須和瀏覽器網址一致。                                                                                          |
| `DB`、`FILES`、`ASSETS`                     | Wrangler 正式配置連接 emfont-production、emfont-production-assets 與 React Router 建置目錄。                                                      |
| `RUNNER_TOKEN`                              | Worker Secret 與 VM 的 /opt/emfont-production/runner.env 必須一致。既有值已建立，輪替時先暫停領件。                                               |
| `EMFONT_URL`                                | VM 連線的正式 Worker origin，使用獨立 workers.dev 別名讓站點轉址不干擾領件。                                                                      |
| `MAILTRAP_API_TOKEN`、`MAILTRAP_FROM_EMAIL` | Mailtrap Email Sending 寄件權限及已驗證網域的寄件地址。新會員收信驗證後才能建立 Passkey。                                                         |
| `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET`  | 專案綁定使用 GitHub OAuth App，回呼為 https://emfont.com/api/account/github/callback 。僅處理本人公開 repo 的最新正式 Release 中獨立 TTF 或 OTF。 |
| `DISCORD_WEBHOOK_URL`                       | Discord 頻道 Webhook，供新作品、換圖與系統錯誤使用。未設定時略過發送。                                                                            |

在 Cloudflare 的 **Workers & Pages → emfont-production → Settings → Variables and Secrets** 分別加入所需的 Secret。也可在根目錄執行下列指令，每次只輸入一個值，替換成表內對應名稱。請勿將值寫入提交、前端或聊天紀錄。

```sh
pnpm --filter @emfont/api exec wrangler secret put MAILTRAP_API_TOKEN -c wrangler.production.jsonc
```

第一次建立管理員前，先在正式網域完成 Email 驗證。在 D1 的 emfont-production 核對該帳號，再對該筆已驗證的 ID 執行 `UPDATE accounts SET role='admin' WHERE id=? AND active=1`。核對只更新一筆。之後從頭像進入後台管理角色。沒有預設帳號。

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
