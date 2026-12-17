# 字型任務服務

Python 3 主程序一次取一筆工作，只需要標準函式庫和 Docker CLI。每筆工作啟動一個無網路、唯讀根目錄的 [Rust 轉檔容器](../runner)，容器只看得到該次的輸入目錄和空白輸出目錄。Runner 不需要 Cloudflare 帳戶、D1 或 R2 憑證。主程序能操作 Docker daemon，請限制主機登入和程式檔寫入權限。

## 安裝

先套用 D1 migrations，部署已註冊 `registerFonts` 的 Worker，綁定 `DB` 和 `FILES`。以 Worker secret 設定隨機的 `RUNNER_TOKEN`。在有 Docker 和 systemd 的 Linux VM 上，以 root 從儲存庫根目錄執行下列指令。

```sh
docker build -t emfont-runner:local apps/runner
id emfont-runner >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin emfont-runner
install -d -m 0755 /opt/emfont-production
install -m 0644 apps/runner-service/runner.py /opt/emfont-production/
install -m 0644 apps/runner-service/emfont-runner.service /etc/systemd/system/
```

建立只允許 root 讀寫的 `/opt/emfont-production/runner.env`，每行一個變數。將 `EMFONT_URL` 設為 HTTPS Worker origin，`RUNNER_TOKEN` 設為相同的隨機值。避免把金鑰寫進命令歷程、映像檔或 Git。確認主機有 docker 群組和足夠的 CPU、記憶體，預設每個容器上限為 2 CPU 和 1 GiB。

```sh
systemctl daemon-reload
systemctl enable --now emfont-runner
journalctl -u emfont-runner -f
```

安裝新版 Python 程式後執行 `systemctl restart emfont-runner`。更新容器映像時，下一筆工作會自動採用新映像。主程序透過 systemd 的 `StateDirectory` 建立工作暫存目錄，正常完成或失敗時都會清理。

領件心跳只表示 Python 服務能連線。清理 Docker 後請執行 `docker image inspect emfont-runner:local --format "{{.Id}}"`。若映像遺失，先用上方建置指令恢復，再排入工作。轉檔容器使用 `--pull=never`，不會自動下載映像。

## 匯入及查驗

在已載入 `EMFONT_URL`、`RUNNER_TOKEN` 的受信任終端機中，使用 Node.js 執行下列指令。`$INPUT` 是已核對授權、版本和 SHA-256 的原始檔目錄。

```sh
node apps/runner-service/import.mjs GenYoGothicTW v2.100 400 "$INPUT/GenYoGothicTW.otf" packages/font-packs/generated/zh-Hant.bin
node apps/runner-service/import.mjs ChenYuLuoYan v2.0 100 "$INPUT/ChenYuLuoYan.ttf" packages/font-packs/generated/zh-Hant.bin
```

指令先上傳計畫和原始檔，再等候最多 30 分鐘。加上 `--queue-only` 可以只排入佇列。相同家族與版本再次匯入時，只有完全相同的來源、字重和計畫可取回原任務。變更任一輸入、調整轉檔工具或要重新發佈時，請建立新版本。

- 每 20 秒輪詢一次，租約長 180 秒，執行中每 30 秒續約。失敗或租約逾期合計最多嘗試三次。後台可重新排入失敗工作。
- Worker 驗證來源及計畫雜湊、WOFF2 標頭與檔案雜湊、分包索引、碼位範圍、CSS 和 manifest。檢查完成後一次更新 D1。舊任務晚完成時仍保留新版指標。
- 每個版本目前只有一個靜態字重。讀取 `/api/fonts/GenYoGothicTW` 可取得版本、字重、實際 CSS 字型名和各項產物網址。`/css/GenYoGothicTW.css?weight=400` 和 `/download/GenYoGothicTW` 預設取目前版本。加上 `version` 可指定已發佈版本。
- 版本別名快取 60 秒，指定版本和雜湊路徑快取一年。原始檔與輸出分開保存，請保留所有已發佈版本引用的檔案。

## 本機整合測試

將同一份原始檔及 Rust CLI 產生的完整目錄交給測試。測試會啟動隔離的 Wrangler 本機 Worker、D1 和 R2，驗證重試、舊租約、缺少分包、索引不符、工作亂序完成及公開下載雜湊。測試結束會移除暫存環境。

```sh
node apps/runner-service/verify.mjs "$INPUT/ChenYuLuoYan.ttf" "$OUTPUT"
```
