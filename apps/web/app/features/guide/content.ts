export const guides = [
	[
		"start",
		"快速開始",
		"從第一行 CSS 開始",
		"在字型詳情的「取得字型」複製 CSS。把 @import 放在樣式表開頭，再把 font-family 與 font-weight 套到你想改變的段落。",
		"開啟開發者工具的 Network 分頁，重新整理後篩選 Font。用 Rendered Fonts 確認實際繪製文字的字型。你也可以在服務狀態頁測試這台裝置是否能載入字型。"
	],
	[
		"loading",
		"字型如何載入",
		"瀏覽器如何依照文字選取字型分包",
		"每款已發布的字型在上線前就會分成多個 WOFF2 檔案。CSS 裡每條 @font-face 都有 unicode-range，用來標示該檔案提供的文字。瀏覽器根據實際繪製的文字下載分包，選用相同字型的頁面也能重用已下載的分包。",
		"頁面載入時，emfont 會提供先前發布的固定分包。傳輸量取決於文字分布、實際載入的字型和瀏覽器快取。需要在離線環境使用時，可到字型詳情下載完整字型。"
	],
	[
		"react",
		"用在 React",
		"在全站與個別元件之間選擇",
		'把下方引入碼放進全站 CSS，在根元件匯入這份樣式。只想套用到標題時，把 body 改成 .title，並在標題加上 className="title"。',
		"請保留後備字型。為標題預留行高，使用慢速網路測試字型切換前後的版面。"
	],
	[
		"api",
		"CSS 與字型 API",
		"用字型 ID 和字重指定樣式",
		"使用 /css/{family}.css?weight={weight} 載入字型。family 區分大小寫。源樣黑體 GenYoGothicTW 提供 400，辰宇落雁體 ChenYuLuoYan 提供 100，CSS 名稱為 EmfontInkThin。",
		"GET /api/fonts/{family} 會回傳目前發布的字型名稱、CSS 名稱、字重、版本，以及 manifest、CSS、字碼索引和下載的路徑。GET /download/{family} 可下載目前的完整字型。需要動態選包時，向 /g/{family} 傳送 JSON 格式的 POST 請求，在 words 欄位提供文字。回應的 packs 列出檔案網址與適用範圍，missing 列出缺字。"
	],
	[
		"privacy",
		"資料與隱私",
		"了解試排、帳號及公開投稿會用到哪些資料。",
		"試排文字、字級和比較清單會保存在目前的瀏覽分頁。分享連結預設不含試排文字。勾選「連同文字分享」後，任何拿到連結的人都能看見寫入網址的文字。搜尋及篩選條件也可能出現在網址裡。",
		"登入與維護帳號會用到電子郵件、登入工作階段與個人資料。啟用電子郵件登入時，驗證碼會透過 Mailtrap 寄送。使用通行密鑰時，emfont 會保存公開金鑰、名稱和註冊或使用時間。瀏覽器的登入 Cookie 有效期為 30 天。你可在帳號設定查看各工作階段的瀏覽器、作業系統、登入與到期時間，並撤銷指定裝置的登入。預設頭像會使用電子郵件的 SHA-256 雜湊值向 Gravatar 取得，你也可以上傳自己的頭像。顯示名稱與頭像會隨公開留言顯示。"
	]
];
export const privacySections = [
	[
		"delivery",
		"字型分包",
		"使用 CSS 時，瀏覽器自行比對字型範圍。使用 emfont.js 時，指定區塊的文字會先去重和排序，再傳給選包服務。程式略過可編輯文字與輸入欄位的值。請勿將動態選包套用於私人內容，可以使用 data-emfont-ignore 排除區塊。"
	],
	[
		"library",
		"收藏與投稿",
		"登入後，字型和作品收藏會保存在帳號中。你可以在「我的收藏」建立或撤銷公開連結，分享內容包含收藏的字型。作品投稿會保存圖片、標題、說明、分類及字型標記，公開後可在探索頁及相關字型頁瀏覽。新增作品或更換圖片時，會透過 Discord 將標題、公開連結與字型通知管理團隊。請在投稿前確認圖片適合公開。"
	],
	[
		"source",
		"字型專案與 GitHub",
		"綁定 GitHub 後，emfont 會保存帳號識別碼與使用者名稱。安裝 GitHub App 後，我們會記錄安裝識別碼。投稿時會保存字型授權、字檔、版本與來源資訊，包含選取的公開儲存庫、Release 附件及 ZIP 內的字檔路徑。前往 GitHub 授權時，此分頁會暫存投稿表單文字，15 分鐘內返回可恢復草稿。開啟自動更新後，emfont 會依 GitHub 通知及定期檢查追蹤正式版本。你可在「我的字型」停止追蹤，或在帳號設定解除綁定。"
	],
	[
		"external",
		"網頁預覽與外部服務",
		"按下「分析」後，瀏覽器會將輸入的網址送給 emfont，伺服器再讀取公開網頁及其樣式表。請避免輸入含私人參數的網址。複製文件會將 Markdown 寫入剪貼簿。選擇在外部 AI 服務開啟時，文件內容會透過網址傳給該服務。"
	],
	[
		"storage",
		"保存與清除",
		"登出後會結束目前的登入工作階段。個人資料、收藏及投稿會保存在帳號中。你可在帳號設定修改資料和下載 JSON。匯出包含個人資料、GitHub 綁定資訊、通行密鑰與登入裝置紀錄、收藏與分享清單、留言、作品、設計師認領和字型投稿及舉報紀錄。匯出只包含資料紀錄，圖片、字型檔和登入憑證不會隨附。若要刪除帳號或更正公開投稿，請聯絡我們。"
	],
	["contact", "聯絡我們", "如需更正作品資訊或詢問資料處理方式，請透過「關於 emfont」的聯絡方式與團隊聯繫。提供相關頁面網址即可，請勿附上密碼或驗證碼。"]
];
export type Story = {
	slug: string;
	title: string;
	category: "字裡行間" | "更新公告";
	date: string;
	lead: string;
	cover: string;
};
export const stories: Story[] = [
	{
		slug: "font-subsetting",
		title: "切中文字型，為什麼要留一個空白？",
		category: "字裡行間",
		date: "2026-12-15",
		lead: "我們在頁面上只寫了「臺灣」兩個字。拿掉字型載入規則裡的半形空白，整行字竟然跟著移動了。這個小實驗，改變了我們設計下一版 emfont 的方式。",
		cover: "/blog/font-subsetting.svg"
	}
];
export const tools = [
	["analyze", "整頁預覽", "查看公開網頁的 CSS 字型設定，試著替它換字型"],
	["compare", "字型比較", "疊印看筆畫，逐行讀整句"]
];
export const nav = [
	["/fonts", "瀏覽字型"],
	["/explore", "探索"],
	["/tools", "工具"],
	["/docs", "文件"],
	["/blog", "部落格"]
];
export const links = [
	...nav,
	["/designer", "設計師"],
	["/tree", "字型關係樹"],
	["/about", "關於 emfont"],
	["/status", "服務狀態"],
	["/dashboard", "我的字型"],
	["/dashboard/works", "我的作品"],
	["/dashboard/favorites", "我的收藏"],
	["/settings", "帳號設定"]
];
export const titles: Record<string, string> = Object.fromEntries([
	...links,
	...tools.map(a => ["/tools/" + a[0], a[1]]),
	...stories.map(a => ["/blog/" + a.slug, a.title]),
	...guides.map(a => ["/docs/" + a[0], a[1]]),
	["/", "讓好字型，走進更多人的故事。"],
	["/fonts", "瀏覽字型"],
	["/explore", "設計作品"],
	["/docs", "使用文件"],
	["/tools", "字型工具"],
	["/login", "登入"],
	["/status#selftest", "字型自我測試"],
	["/explore/submit", "投稿作品"],
	["/dashboard/fonts/new", "新增字型"]
]);
