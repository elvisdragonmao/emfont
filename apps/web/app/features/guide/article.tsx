import { family, fonts, works } from "@emfont/catalog";
import { Go } from "@emfont/ui";
import { Print } from "../community/gallery";
import { stories } from "./content";
import "./reading.css";
const covers: Record<string, string> = {
	spacing: "press",
	collection: "tide",
	checks: "moon",
	typesetting: "isle",
	tags: "forest",
	punctuation: "letters",
	shop: "light",
	cafe: "menu",
	first: "grid",
	vertical: "oolong",
	album: "swing"
};
function Cover({ id }: { id: string }) {
	const work = works.find(x => x.id === covers[id])!;
	return <Print x={{ ...work, photo: undefined }} />;
}
export function StoryIndex({ category }: { category: string | null }) {
	if (category === "更新公告")
		return (
			<div className="updates localChange">
				{stories
					.filter(s => s[2] === category)
					.map(([id, title, , lead]) => (
						<Go key={id} className="updateRow" to={"/blog/" + id}>
							<div className="cover">
								<Cover id={id} />
							</div>
							<div>
								<h2>{title}</h2>
								<p>{lead}</p>
							</div>
							<span aria-hidden>↗</span>
						</Go>
					))}
			</div>
		);
	return (
		<div className="stories localChange" key={category}>
			{stories
				.filter(s => !category || s[2] === category)
				.map(([id, title, sub, p]) => (
					<Go key={id} className="storyCard" to={"/blog/" + id}>
						<div className="cover">
							<Cover id={id} />
						</div>
						<div>
							<small>{sub}</small>
							<h2>{title}</h2>
							<p>{p}</p>
							<b>閱讀文章 ↗</b>
						</div>
					</Go>
				))}
		</div>
	);
}
export function Article({ slug }: { slug: string }) {
	const i = stories.findIndex(a => a[0] === slug);
	const [, title, sub, lead, end] = stories[i];
	return (
		<article className="journal">
			<div className="spread">
				<Go to={sub === "更新公告" ? "/blog?category=更新公告" : "/blog"}>← {sub === "更新公告" ? "更新公告" : "部落格"}</Go>
				<small>{sub}</small>
			</div>
			<h1>{title}</h1>
			<p className="lede">{lead}</p>
			<div className="reading">
				{slug === "typesetting" ? (
					<Typesetting />
				) : slug === "tags" ? (
					<Tags />
				) : (
					<>
						<figure>
							<Cover id={slug} />
							<figcaption>
								{works.find(x => x.id === covers[slug])?.title}　／　<Go to={"/explore/" + covers[slug]}>查看設計作品 ↗</Go>
							</figcaption>
						</figure>
						{slug === "cafe" &&
							fonts.slice(0, 2).map(f => (
								<Go key={f.id} className="block my-6" style={{ fontFamily: family(f), fontSize: "clamp(26px,5vw,54px)" }} to={"/fonts/" + f.id}>
									字裡行間 <small className="text-sm">{f.name} ↗</small>
								</Go>
							))}
					</>
				)}
				<p>{end}</p>
				{sub === "更新公告" && (
					<Go className="pill w-fit" to={slug === "spacing" ? "/fonts/Iansui#try" : slug === "checks" ? "/status" : "/tools/compare"}>
						{slug === "spacing" ? "試排文字" : slug === "checks" ? "開始測試" : "比較字型"} ↗
					</Go>
				)}
			</div>
			<div className="nextReads">
				<h2>延伸閱讀</h2>
				{[1, 2].map(n => {
					const [id, label] = stories[(i + n) % stories.length];
					return (
						<Go className="spread" key={id} to={"/blog/" + id}>
							{label} <span>↗</span>
						</Go>
					);
				})}
				<Go className="pill" to="/blog">
					所有文章 →
				</Go>
			</div>
		</article>
	);
}
function Tags() {
	return (
		<>
			<h2>看一看「永」的收筆</h2>
			<dl>
				{[
					["黑體、圓體", "先找筆畫的兩端。黑體常見平直的切口，圓體把轉角磨得柔和。"],
					["明體、宋體", "留意橫畫末端的小三角，以及橫細豎粗的對比。兩個名稱在不同地區常有交集。"],
					["楷體、手寫", "試排自己的名字，看看撇捺的方向與運筆的停頓。"],
					["等寬、像素", "等寬描述字元佔用的寬度，像素描述輪廓如何由格點組成。"],
					["調和字、復古、印刷", "這幾個詞描述混合的造形和風格。可以再疊加語言，縮小範圍。"]
				].map(([name, note]) => (
					<div key={name}>
						<dt>{name}</dt>
						<dd>{note}</dd>
					</div>
				))}
			</dl>
			<h2>寄物室裡有什麼？</h2>
			<p>「可變字型」能在同一個字型檔裡連續調整字重、字寬等屬性，可調的項目依字型而定。</p>
			<p>「彩色字體」把顏色做進字形裡，一個字就能有好幾種顏色。</p>
			<aside>每套字型的詳情頁都有授權原文。收藏之前，順手確認你會用到的字重與語言。</aside>
			<Go to="/fonts">回到篩選 ↗</Go>
		</>
	);
}
function Typesetting() {
	return (
		<>
			<h2>從一張對折的紙開始</h2>
			<p>
				把 A4 紙對折，封面寫上<em>島嶼誌</em>，翻到第二頁。現在給自己一個限制，<strong>只用兩種字重</strong>。先把注意力放在<mark>行與行之間的白</mark>。
				<sup>
					<a href="#fn1" id="ref1">
						1
					</a>
				</sup>
			</p>
			<blockquote>
				翻到下一頁以前，你會先在哪裡停一下？
				<footer>
					製作筆記，<cite>第一回校樣</cite>
				</footer>
			</blockquote>
			<h3>先決定正文的尺度</h3>
			<p>
				拿出一段有對話的文字。試試「<q>海風來了。</q>」和{" "}
				<ruby>
					潮汐<rt>cháo xì</rt>
				</ruby>
				，看看連續的引號和注音是否擠在一起。
			</p>
			<figure>
				<Cover id="typesetting" />
				<figcaption>
					圖一　布面上的書名與卷期，取自 <Go to="/explore/isle">島嶼誌</Go>。
				</figcaption>
			</figure>
			<h4>三個距離，三次校樣</h4>
			<ol>
				<li>
					坐下來，把刊物放在桌上。
					<ul>
						<li>留意每行的起點。</li>
						<li>遮住圖片，只看段落的形狀。</li>
					</ul>
				</li>
				<li>靠近看標點，退後看標題。</li>
				<li>換一盞燈，重新讀一遍。</li>
			</ol>
			<div className="tableScroll">
				<table>
					<caption>表一　這一期的排版紀錄</caption>
					<thead>
						<tr>
							{["元素", "字型", "字級", "行高", "每行字數"].map(s => (
								<th key={s}>{s}</th>
							))}
						</tr>
					</thead>
					<tbody>
						{[
							["章名", "思源宋體", "32", "1.4", "10"],
							["正文", "芫荽", "18", "1.9", "32"],
							["圖說", "思源黑體", "14", "1.6", "24"]
						].map(([a, ...row]) => (
							<tr key={a}>
								<th scope="row">{a}</th>
								{row.map(x => (
									<td key={x}>{x}</td>
								))}
							</tr>
						))}
					</tbody>
					<tfoot>
						<tr>
							<td colSpan={5}>字級單位為 px，行高以字級的倍數記錄。</td>
						</tr>
					</tfoot>
				</table>
			</div>
			<h5>把決定寫進樣式表</h5>
			<p>
				用 <code>max-inline-size</code> 限制行長。按 <kbd>⌘</kbd> + <kbd>0</kbd> 回到原始大小，對比兩份樣張。
			</p>
			<pre>
				<code>{".essay {\n  max-inline-size: 32em;\n  line-height: 1.9;\n  text-wrap: pretty;\n}"}</code>
			</pre>
			<h6>第二次修訂</h6>
			<p>
				圖說從 <del>12 px</del> 調到 <ins>14 px</ins>。再看單位 m<sup>2</sup>、化學式 H<sub>2</sub>O 和縮寫 <abbr title="Cascading Style Sheets">CSS</abbr> 的基線。
			</p>
			<aside>
				<b>校對提醒</b>
				<p>用手機直向讀一次，也把畫面橫過來。表格太寬時，讓讀者可以單獨橫捲。</p>
			</aside>
			<hr />
			<h2>付印之前</h2>
			<dl>
				<dt>字面</dt>
				<dd>字形在方框裡實際佔據的範圍。</dd>
				<dt>行長</dt>
				<dd>一行文字排出去的長度，會影響視線如何回到下一行。</dd>
			</dl>
			<ul className="checklist">
				<li>
					<input type="checkbox" checked readOnly /> 確認圖說和頁碼
				</li>
				<li>
					<input type="checkbox" readOnly /> 用紙本檢查跨頁
				</li>
			</ul>
			<details>
				<summary>如果翻頁時只剩一行字呢？</summary>
				<p>試著縮短前一段，或讓最後兩行一起移到下一頁。先讀過兩頁再決定。</p>
			</details>
			<small id="fn1">
				1　這裡以一個全形字的寬度為基準。<a href="#ref1">回到內文 ↑</a>
			</small>
		</>
	);
}
