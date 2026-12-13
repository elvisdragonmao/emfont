export const guides = [
	[
		"start",
		"快速開始",
		"從第一行 CSS 開始",
		"挑一套字，在「取得字型」選字重，再切換到 CSS。把 @import 放在樣式表第一行，再把 font-family 套到想改變的段落。",
		"開啟開發者工具的 Network 分頁，重新整理並篩選 Font。確認檔案已載入，也要在 Rendered Fonts 檢查實際繪製中文字的字型。"
	],
	[
		"loading",
		"字型如何載入",
		"從數萬個字裡挑出一句話",
		"一份網頁裡，同一個「我」出現十次，只需要一個字形。字型子集移除不需要的字形並保留排版所需的資料。",
		"分包會讓不同頁面共用快取。實際傳輸還會受到字重、快取、文字分布與請求次數影響。"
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
		"CSS 介面",
		"用字型 ID 和字重指定樣式",
		"從字型詳情複製連結。字型 ID 區分大小寫，網址最後一段為所選的數字字重與 .css。",
		"範例引用既有的 font.emtech.cc 服務。這個展示站只提供本機樣張，沒有新的公開轉檔介面。"
	],
	[
		"privacy",
		"資料與隱私",
		"文字與收藏存在哪裡",
		"試排文字留在這個瀏覽分頁。只有主動分享文字，才會把內容帶入網址。篩選與搜尋字型名稱會反映在網址上。",
		"示範帳號、投稿和收藏記在本機瀏覽器。請勿填寫私人資料。到帳號設定可清除展示狀態。"
	]
];
export const stories = [
	[
		"cafe",
		"同一句店名，換一套字會怎麼樣？",
		"選字筆記",
		"站在街口，最先看到的是那四個字。宋體有細細的橫畫，遠看仍留下幾道很深的直線。把它放在雨棚之上，空白就像窗戶一樣透氣。",
		"進了店，客人會站在黑板前讀一會兒。把同一句換成芫荽，收筆多了些人的痕跡。招牌要讓人認出地方，菜單則可以陪人慢慢選。"
	],
	[
		"prototype",
		"從一個「永」字開始",
		"更新公告",
		"試排室已經收錄十六套字型。你可以先觀察同一個字的比例，再帶著自己的標題去比較。",
		"新增字形疊印和缺字反查。試排文字預設留在分頁裡，想請朋友一起選字時，再決定是否一併分享。"
	]
];
export const tools = [
	["analyze", "整頁預覽", "看一個網頁用了哪些字，試著替它換字型"],
	["compare", "字型比較", "並排看整句，疊印看筆畫"]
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
	["/dashboard/author", "作者工作區"],
	["/settings", "帳號設定"]
];
export const titles: Record<string, string> = Object.fromEntries([
	...links,
	...[...tools.map(a => ["/tools/" + a[0], a[1]]), ...stories.map(a => ["/blog/" + a[0], a[1]]), ...guides.map(a => ["/docs/" + a[0], a[1]])],
	["/", "讓好字型，走進更多人的故事。"],
	["/fonts", "瀏覽字型"],
	["/explore", "設計作品"],
	["/docs", "使用文件"],
	["/tools", "字型工具"],
	["/login", "登入"],
	["/status#selftest", "字型自我測試"],
	["/explore/submit", "投稿案例"],
	["/dashboard/author/fonts", "字型與版本"],
	["/dashboard/author/upload", "上傳版本"],
	["/dashboard/author/requests", "缺字需求"],
	["/dashboard/author/explore", "確認使用案例"]
]);
