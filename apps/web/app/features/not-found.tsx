import { Go } from "@emfont/ui";
export default function Missing() {
	return (
		<div className="empty">
			<h1>這一頁，留白了。</h1>
			<p>找不到這個網址。從字型目錄重新開始吧。</p>
			<Go className="pill ink" to="/fonts">
				探索字型 ↗
			</Go>
		</div>
	);
}
