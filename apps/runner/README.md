# emfont 靜態分包 Runner

一次處理一份已審核的靜態 TTF 或 OTF。程式只讀本機原檔與凍結的分包表，不連線、不接收網頁文字，也不負責發布。從儲存庫根目錄執行下列範例。先把原檔和授權放在 `$SOURCES`，輸出目錄必須是空的。

```sh
docker build -t emfont-runner:local apps/runner
out=$(mktemp -d)
docker run --rm --read-only --network none --user "$(id -u):$(id -g)" \
  --memory 1g --cpus 2 \
  -v "$SOURCES:/sources:ro" \
  -v "$PWD/packages/font-packs/generated:/plans:ro" \
  -v "$out:/output" emfont-runner:local \
  /sources/GenYoGothicTW.otf /plans/zh-Hant.bin GenYoGothicTW 400 /output
```

參數依序為原檔、計畫、CSS 字型家族、CSS 字重與輸出目錄。字重直接採用服務設定，不改寫來源的 OS/2。辰宇落雁 v2.0 的參數為 `/sources/ChenYuLuoYan.ttf /plans/zh-Hant.bin EmfontInkThin 100 /output`。該版本保留原始名稱，Runner 依原檔 SHA-256 辨識後，將衍生檔內部名稱改為 EmfontInkThin，保留原作者和授權紀錄。其他來源或版本上線前仍須審查授權與保留名稱。發布端應一併提供原始授權全文。

## 產物與檢查

- 原生 HarfBuzz 預處理一次，依 cmap 和計畫分組。所有排版功能和文字系統都參與字形相依性計算。Google WOFF2 使用 transforms 和 Brotli Q11，每包寫出前都會解碼，比對完整 cmap。
- `<sha256>.woff2` 對應網站的 `/fonts/<sha256>.woff2`。`font.css` 只合併同包內連續的 Unicode 碼位。
- `index.bin` 每列 514 bytes，前兩個位元組為頁號，接著是 256 個包號，均為小端序 uint16。缺頁或包號 0 代表缺字。詳見[分包規格](../../docs/font-packs.md)。
- 成功時最後寫出 `manifest.json`，含來源、計畫、CSS、反查表、每包 SHA-256、實際涵蓋範圍和包長度。發生錯誤時可能留下部分檔案，呼叫端只應接受結束碼 0 的完整成果，重試需使用新的空目錄。
- 不同版本的 HarfBuzz、WOFF2 或 Brotli 可能產生不同檔案。正式建置應固定 Docker image digest，並記錄來源、計畫、字重與家族名稱。

Docker 建置會以 DejaVu Sans 執行原生往返測試。本機開發需 Rust 1.90 以上、C++17 編譯器和 pkg-config 可見的 harfbuzz-subset、libwoff2enc、libwoff2dec。在此目錄執行 `RUNNER_TEST_FONT=/path/to/static.ttf cargo test --locked -- --include-ignored`，測試字型須有空格與大寫 A。
