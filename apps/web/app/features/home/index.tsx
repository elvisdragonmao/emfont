import { Go } from "@emfont/ui";
import { List, MagnifyingGlass } from "@phosphor-icons/react";
import { useEffect } from "react";
import { openPanel } from "../state";
import style from "./home.css?url";
export const links = () => [{ rel: "stylesheet", href: style }];
export default function Home() {
	useEffect(() => {
		let cancelled = false,
			unmount: (() => void) | undefined;
		import("./walk.js").then(({ mount }) => {
			if (!cancelled) unmount = mount();
		});
		return () => {
			cancelled = true;
			unmount?.();
		};
	}, []);
	return (
		<div className="walk">
			<header>
				<a href="#street" aria-label="emfont">
					<img src="/cafe/logo.svg" alt="emfont" />
				</a>
				<nav>
					<Go to="/fonts">探索字型</Go>
					<button aria-label="搜尋" onClick={() => openPanel("搜尋")}>
						<MagnifyingGlass size={21} />
					</button>
					<button aria-label="選單" onClick={() => openPanel("選單")}>
						<List size={24} />
					</button>
				</nav>
			</header>
			<div id="world" role="img" aria-label="走過手繪街道，推門進入字裡行間咖啡館，看見字型、濃縮咖啡機、正在聊天的兩隻龍與一隻貓和自己的筆記本。">
				<canvas></canvas>
			</div>
			<main>
				<section id="street">
					<article className="active">
						<h1>
							讓好字型，
							<br />
							走進更多人的故事。
						</h1>
						<p>
							emfont 是免費的中日韓網頁字體服務，
							<br />
							也是一個開源字體社群。
						</p>
						<div className="coverActions">
							<Go className="button" to="/fonts">
								探索字型
							</Go>
							<Go className="button light" to="/explore">
								來點靈感
							</Go>
						</div>
					</article>
					<button
						className="cue"
						aria-label="往下捲動到咖啡館"
						onClick={() => document.getElementById("cafe")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })}
					>
						<svg width="32" height="20" viewBox="0 0 32 20">
							<path d="M3 3l13 12L29 3" fill="none" stroke="currentColor" strokeWidth="1.8" />
						</svg>
					</button>
				</section>
				<section id="cafe">
					<article>
						<h2>不必微軟正黑。</h2>
						<p>emfont 收錄超過上百款免費的中日韓字體，多數可以用在網頁、海報，甚至商業專案。</p>
						<p>有些話，值得用更好的字說，表達你最深的情感。</p>
					</article>
				</section>
				<section id="espresso">
					<article>
						<h2>
							中文字型很大，
							<br />
							你的網頁不用。
						</h2>
						<p>一套中文字型動輒上萬字、十幾 MB，但一個網頁通常只用到其中幾百個字。</p>
						<p>emfont 只傳送頁面上真正用到的字，小到載入時幾乎感覺不到。</p>
						<p>挑一套喜歡的字，複製一行 CSS，其他交給我們。</p>
						<Go className="under" to="/fonts/NotoSerifTC?example=cafe#measure">
							對了，你那裡大嗎？ ↗
						</Go>
					</article>
				</section>
				<section id="people">
					<article>
						<h2>
							每一個字，
							<br />
							都值得被好好看見。
						</h2>
						<p>讓造字的人，與用字的人，在這裡相遇。</p>
						<p>在這裡，你可以分享自己創作的字型，也可以讓字型作者看見，他們的作品如何成為別人故事的一部分。</p>
					</article>
				</section>
				<section id="story">
					<article>
						<h2>
							下一個故事，
							<br />
							從你的文字開始。
						</h2>
						<div className="actions">
							<Go className="button" to="/fonts">
								探索字型
							</Go>
							<a className="under" href="https://t.me/emfont">
								加入社群 ↗
							</a>
						</div>
					</article>
				</section>
			</main>
			<div id="targets" aria-label="店內字型"></div>
			<button id="back" hidden>
				<span></span>　×
			</button>
		</div>
	);
}
