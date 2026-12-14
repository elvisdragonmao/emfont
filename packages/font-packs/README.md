# 共用字型分包表

`zh-Hant-v3` 的第 1 包保留 U+0020、拉丁字母與通用組合附標，涵蓋臺羅和白話字的組字需求。從第 2 包起，按固定 Noto Sans TC CSS 快照的宣告順序分配。核心包優先，重複碼位歸給首次出現的包，保留每份宣告的包號。v2 把「灣」放入「臺」所在的包，讓辰宇落雁體保留「臺灣」的 GPOS 字距調整。v3 把源樣黑體有 GPOS 配對的拉丁字母、希臘字母、西里爾字母及相關標點放入第 1 包，假名及相關標點放入第 100 包。表外碼位依 `10000 + (codePoint >>> 7)` 分組，每 128 個碼位一包，包含罕用漢字和私用區。字型建置依原檔的 cmap 決定每包有哪些字。

`generated/zh-Hant.bin` 以小端序 `uint32` 儲存例外。每筆為 `codePoint * 2048 + packId`，按碼位遞增排列，包號介於 1 和 2047。檔案的 SHA-256 是 `PACK_PLAN_HASH`。`createPackLookup(bytes)` 接收 `ArrayBuffer` 或 `Uint8Array`，回傳可重複使用的查詢函式。無效碼位回傳 0。

`plans/zh-Hant/v1/google.css.gz` 保存以 Mac Chrome 131 請求取得的 [Google Fonts Noto Sans TC 400 CSS](https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400&display=swap) v40 快照。解壓後的 SHA-256 固定於 `plan.ts`。此快照提供分組用的碼位範圍與原始網址，字型包由各自具備授權的來源字型建置。

```sh
pnpm --filter @emfont/font-packs generate
pnpm --filter @emfont/font-packs test
```

產生與測試使用 Git 內的快照。測試會比對重新產生的二進位檔和版本資訊，確認結果可重現。
