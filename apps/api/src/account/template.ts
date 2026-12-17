export function verificationEmail(code: string, change: boolean) {
	const title = change ? "更改登入信箱" : "登入驗證碼";
	const expiry = "請於 10 分鐘內在原瀏覽器輸入。";
	return {
		subject: "emfont " + title,
		text: `emfont ${title}\n\n${code}\n\n${expiry}`,
		html: `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>emfont ${title}</title>
</head>
<body style="margin:0;background-color:#f6f4ef;color:#211f1c;color-scheme:light only">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f6f4ef">
<tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fffefa" style="max-width:480px;border-radius:24px">
<tr><td align="center" style="padding:36px 12px 0;font:italic 800 26px Arial,sans-serif;letter-spacing:-1px;color:#211f1c">emfont</td></tr>
<tr><td align="center" style="padding:32px 12px 0;font:500 22px/1.4 'Songti TC','PMingLiU',serif;color:#211f1c">${title}</td></tr>
<tr><td align="center" style="padding:16px 8px 24px 14px;font:500 42px/1.3 'SFMono-Regular',Consolas,monospace;letter-spacing:6px;color:#211f1c;white-space:nowrap">${code}</td></tr>
<tr><td align="center" style="padding:0 12px 36px;font:15px/1.5 'PingFang TC','Microsoft JhengHei',sans-serif;color:#605d56">${expiry}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
	};
}
