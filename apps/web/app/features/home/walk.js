// Percentages of the corresponding stills, used only if WebGL is unavailable.
const stillPositions = {
	d: [
		[15.66, 15.64, 20.55, 42.54],
		[40.97, 28.01, 19.93, 16.94],
		[65.58, 34.67, 9.47, 18.81],
		[74.2, 27.15, 14.31, 8.15]
	],
	m: [
		[8.67, 24.54, 23.89, 14.29],
		[38.1, 28.7, 23.18, 5.69],
		[66.72, 30.93, 11.01, 6.32],
		[76.74, 28.41, 16.64, 4.5]
	]
};
import { readers } from "./guests.js";
import { T, faces, resetScene, scene } from "./pen.js";
import { espresso, room } from "./shop.js";
import { outside } from "./street.js";
export function mount() {
	const controller = new AbortController();
	const { signal } = controller;
	let raf, observer, mutation, dispose;
	const on = (event, fn) => window.addEventListener(event, fn, { signal, passive: true });
	const $ = s => document.querySelector(s),
		canvas = $("canvas"),
		world = $("#world");
	const reduce = matchMedia("(prefers-reduced-motion:reduce)");
	const clamp = n => Math.max(0, Math.min(1, n)),
		ease = n => clamp(n) ** 2 * (3 - 2 * clamp(n));
	const cue = $(".cue"),
		header = $(".homeTop"),
		walk = $(".walk");
	const sections = [...document.querySelectorAll(".walk section")];
	const compact = matchMedia("(orientation:portrait),(max-width:650px)");
	const back = $("#back"),
		targets = $("#targets");
	let which = -1,
		focus = 0,
		footerTravel = 0,
		scrollMarks = [],
		dirty = true,
		display = -1;
	function page() {
		let i = 0;
		while (i < 4 && scrollY >= scrollMarks[i + 1] - 1) i++;
		if (i >= 3 && !reduce.matches) {
			// Finish the camera move during the first part of the footer reveal.
			const unit = (scrollMarks[4] - scrollMarks[3]) / 172;
			const distance = (scrollY - scrollMarks[3]) / unit;
			if (distance <= 108) return 3 + distance / 180;
			const duration = 64 + Math.min(56, footerTravel / unit);
			const u = clamp((distance - 108) / duration);
			return 4 - 0.4 * (1 - u) ** 2 * (1 + (2 - duration / 72) * u);
		}
		if (i === 4) return 4;
		return i + clamp((scrollY - scrollMarks[i]) / (scrollMarks[i + 1] - scrollMarks[i]));
	}
	function ui(p) {
		cue.hidden = p > 0.055;
		const i = Math.round(p);
		if (i !== display) {
			sections.forEach((section, j) => {
				const a = section.firstElementChild;
				a.classList.toggle("active", i === j);
				a.inert = i !== j;
			});
			display = i;
		}
		const a = sections[i].firstElementChild;
		// The footer sets the visible frame. Centre the notebook and its caption
		// in the space left above it, releasing both on short screens.
		const h = world.clientHeight;
		const lift = i === 4 ? Math.min(0, walk.getBoundingClientRect().bottom - h) : 0;
		const pan = Math.max(lift, lift * 0.5 - (compact.matches ? 0.28 * h : 0));
		header.style.translate = lift ? "0 " + lift + "px" : "";
		const pastHeader = -lift >= header.offsetHeight;
		if (header.inert !== pastHeader) header.inert = pastHeader;
		world.style.translate = pan === lift ? "" : "0 " + (pan - lift) + "px";
		const alpha = (reduce.matches ? 1 : 1 - ease((Math.abs(i - p) - 0.28) / 0.22)) * (1 - ease(focus * 2));
		a.style.opacity = alpha;
		a.style.transform = "translateY(calc(-50% + " + (pan + (reduce.matches ? 0 : (i - p) * 44)) + "px))";
		a.inert = alpha < 0.5;
		return [a.getBoundingClientRect(), alpha];
	}
	function mark() {
		footerTravel = (document.querySelector("footer")?.offsetHeight || 0) * 0.85;
		scrollMarks = sections.map(s => s.offsetTop);
		ui(page());
	}
	mark();
	function select(n) {
		which = n;
		dirty = true;
		document.body.classList.toggle("zoom", n !== -1);
		back.hidden = n === -1;
		targets.hidden = n !== -1;
		if (n >= 0) {
			back.firstElementChild.textContent = faces[[0, 1, 3, 4][n]];
			back.setAttribute("aria-label", back.firstElementChild.textContent + "，回全景");
			back.focus({ preventScroll: true });
		}
	}
	back.onclick = () => select(-1);
	world.onclick = () => {
		if (which !== -1) select(-1);
	};
	on("keydown", e => {
		if (e.key === "Escape") select(-1);
	});
	targets.replaceChildren();
	const hits = ["海報", "菜單", "公告", "廁所指標"].map((name, i) => {
		const b = document.createElement("button");
		b.setAttribute("aria-label", "近看" + name);
		b.onclick = () => select(i);
		targets.append(b);
		return b;
	});
	targets.hidden = true;
	// Keep the hit areas attached to the four actual surfaces as the camera moves.
	function project(items, camera, p) {
		targets.hidden = which !== -1 || focus > 0.02 || Math.abs(p - 1) > 0.245;
		if (targets.hidden) return;
		items.forEach((item, i) => {
			const pts = [];
			for (let x of [-0.5, 0.5])
				for (let y of [-0.5, 0.5]) {
					const { width, height } = item.geometry.parameters;
					pts.push(item.localToWorld(new T.Vector3(x * width, y * height, 0)).project(camera));
				}
			let xx = pts.map(q => (1 + q.x) * innerWidth * 0.5),
				yy = pts.map(q => (1 - q.y) * innerHeight * 0.5);
			const l = Math.min(...xx),
				t = Math.min(...yy),
				w = Math.max(...xx) - l,
				h = Math.max(...yy) - t;
			Object.assign(hits[i].style, { left: l + "px", top: t + "px", width: w + "px", height: h + "px" });
		});
	}
	// Position and aim stay in the same coordinate system from the alley to the notebook.
	const route = [
		[0, 1.35, 1.68, 17.82, -0.48, 2.92, 0.35, 52],
		[0.28, 0.32, 1.65, 7.82, 0, 2.39, 0.24, 59],
		[0.48, -0.04, 1.66, 3.65, 0, 1.92, -1, 61],
		[0.68, 0, 1.655, 0.48, -0.25, 1.75, -5, 63],
		[1, 0, 1.58, -0.82, -0.76, 1.91, -7.94, 66],
		[1.24, -0.54, 1.64, -2.84, -0.91, 1.96, -7.3, 58],
		[1.57, -0.58, 1.95, -4.68, -0.88, 1.839, -7.08, 53],
		[2, -0.54, 1.94, -5.01, -0.87, 1.835, -7.07, 55],
		[2.16, -0.54, 1.94, -5.01, -0.87, 1.835, -7.07, 55],
		[2.43, -0.39, 1.83, -4.23, 0.44, 1.51, -6.51, 54],
		[2.7, 0.27, 1.55, -4.04, 3, 1.23, -5.28, 50],
		[3, 0.914, 1.376, -4.22, 3.81, 1.14, -5.215, 46],
		[3.22, 0.967, 1.36, -4.16, 3.89, 1.15, -4.98, 46],
		[3.49, 0.74, 1.72, -3.06, 2.86, 1.018, -3.27, 52],
		[3.77, 1.17, 2.037, -1.754, 2.072, 0.878, -2.46, 51],
		[4, 1.84, 2.29, -1.825, 2.121, 0.836, -2.42, 49]
	];
	const closeups = [
		[-1.65, 2.13, -1.86, -3.11, 2.33, -5.64, 51],
		[-0.74, 2.98, -5.44, -0.98, 2.96, -9.91, 46],
		[0.67, 1.674, -4.04, 1.78, 1.85, -6.31, 40],
		[1.55, 1.76, -4.03, 3.42, 2.79, -7.28, 29]
	];
	function sample(p) {
		let i = route.findIndex(r => r[0] > p) - 1;
		if (i < 0) return route.at(-1).slice(1);
		let a = route[i],
			b = route[i + 1],
			last = route[Math.max(0, i - 1)],
			next = route[Math.min(i + 2, route.length - 1)];
		let span = b[0] - a[0],
			t = clamp((p - a[0]) / span);
		return a
			.map((v, j) => {
				const m = (u, v, w, h) => ((v - u) * (w - v) <= 0 ? 0 : ((w - u) * span) / h);
				const k = m(last[j], v, b[j], b[0] - last[0]),
					h = m(v, b[j], next[j], next[0] - a[0]);
				return v + (b[j] - v) * ease(t) + t * (1 - t) * ((1 - t) * k - t * h);
			})
			.slice(1);
	}
	async function start() {
		const atlas = new Image();
		atlas.src = "/cafe/friends.png";
		await atlas.decode();
		await Promise.all(faces.map((_, i) => document.fonts.load("400 32px F" + i)));
		if (signal.aborted) return;
		const gl = new T.WebGLRenderer({
			canvas,
			antialias: false,
			alpha: false,
			powerPreference: "high-performance"
		});
		const camera = new T.PerspectiveCamera(50, 1, 0.036, 48);
		const rt = new T.WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: true });
		const screen = new T.Scene(),
			flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
		const shader = new T.ShaderMaterial({
			uniforms: {
				ink: { value: rt.texture },
				res: { value: new T.Vector2() },
				copyArea: { value: new T.Vector4() },
				opacity: { value: 1 },
				header: { value: 0 },
				hero: { value: 0 }
			},
			vertexShader: "varying vec2 q; void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}",
			fragmentShader: `varying vec2 q;uniform sampler2D ink;uniform vec2 res;uniform vec4 copyArea;uniform float opacity,header,hero;
float hash(vec2 v){return fract(sin(dot(v,vec2(12.9898,78.233)))*43758.5453);}
void main(){
 vec2 p=q*res;
 float grit=hash(floor(p));
 vec2 drift=vec2(sin(p.y*.065+sin(p.y*.153))+sin(p.y*.301)*.33,cos(p.x*.099)+sin(p.x*.38)*.27);
 vec2 s=q+(drift*.39+(grit-.5)*.48)/res;
 vec3 a=texture2D(ink,s).rgb;
 vec3 b=texture2D(ink,s+vec2(1.6,.78)/res).rgb;
 float strength=clamp((1.-a.r)*1.09+(1.-b.r)*.115-.05,0.,1.);
 vec3 paper=vec3(.96469,.95597,.91310);
 // A broken second pen stroke, registered to the architectural lines.
 float drag=(1.-texture2D(ink,s+(vec2(2.6,-1.55)+drift)/res).r);
 strength=clamp(strength+drag*.108*grit,0.,1.);
 vec2 delta=abs(vec2(q.x,1.-q.y)-copyArea.xy)*res;
 float unit=min(res.x,res.y);
 vec2 extent=copyArea.zw*res;
 vec2 d=delta-extent;
 float dist=length(max(d,0.))+min(max(d.x,d.y),0.);
 float margin=.118*unit;
 float room=smoothstep(-.014*unit,margin,dist+(grit-.5)*.007*unit);
 float sky=smoothstep(copyArea.y+extent.y/res.y-.05,copyArea.y+extent.y/res.y+.095,1.-q.y);
 room=mix(room,min(room,sky+.98*smoothstep(.13,.49,abs(q.x-.5))),hero);
 float visible=mix(1.,.008+.992*room,opacity);
 visible*=mix(1.,smoothstep(header*.65,header*1.35,1.-q.y),max(.3,smoothstep(.055,.21,abs(q.x-.445))));
 vec3 col=mix(paper,vec3(.018,.017,.014),strength*visible);
 gl_FragColor=vec4(col+.014*(grit-.5),1.);
 #include <colorspace_fragment>
 }`
		});
		screen.add(new T.Mesh(new T.PlaneGeometry(2, 2), shader));
		dispose = () => {
			rt.dispose();
			shader.dispose();
			screen.children[0].geometry.dispose();
			gl.dispose();
		};
		const { town, doors, breeze } = outside(),
			shop = room(),
			press = espresso(),
			{ people } = readers(atlas);
		let lastTime = 0,
			focusPose = closeups[0].slice();
		function resize() {
			let w = world.clientWidth,
				h = world.clientHeight,
				d = Math.max(1, Math.min(Math.max(1.25, devicePixelRatio), 2, 1920 / w));
			gl.setPixelRatio(d);
			gl.setSize(w, h, false);
			rt.setSize(Math.floor(w * d), Math.floor(h * d));
			shader.uniforms.res.value.set(w, h);
			shader.uniforms.header.value = $("header").offsetHeight / h;
			camera.aspect = w / h;
			dirty = true;
			mark();
		}
		resize();
		observer = new ResizeObserver(resize);
		observer.observe(world);
		reduce.addEventListener(
			"change",
			() => {
				dirty = true;
			},
			{ signal }
		);
		on("scroll", () => {
			dirty = true;
		});
		function draw(t) {
			raf = requestAnimationFrame(draw);
			const p = page(),
				wind = reduce.matches ? 0 : 1 - ease((p - 0.24) / 0.22),
				animate = !reduce.matches && Math.abs(p - 3) < 0.38;
			if (!dirty && !((wind || animate) && t - lastTime > 40)) return;
			const dt = Math.min(50, t - lastTime);
			lastTime = t;
			dirty = false;
			if (p < 0.67 || p > 1.36) {
				if (which !== -1) select(-1);
			}
			let delta = (which >= 0 ? 1 : 0) - focus;
			focus += reduce.matches || Math.abs(delta) < 0.002 ? delta : delta * (1 - Math.exp(-dt / 88));
			if (Math.abs(delta) > 0.002) dirty = true;
			if (which >= 0) {
				focusPose = focusPose.map((x, i) => {
					const goal = closeups[which][i];
					if (Math.abs(x - goal) > 0.001) dirty = true;
					return T.MathUtils.lerp(x, goal, reduce.matches || focus < 0.14 ? 1 : 0.15);
				});
			}
			const [rect, alpha] = ui(p);
			shader.uniforms.copyArea.value.set(
				(rect.left + rect.width / 2) / innerWidth,
				(rect.top - world.getBoundingClientRect().top + rect.height / 2) / innerHeight,
				rect.width / 2 / innerWidth,
				rect.height / 2 / innerHeight
			);
			shader.uniforms.opacity.value = alpha;
			shader.uniforms.hero.value = display === 0 ? 1 : 0;
			// Hold each specimen in frame throughout the portion where it can be selected.
			const pathTime = p <= 1 ? p + 0.81 * p * p * (1 - p) : p <= 1.16 ? 1 + (p - 1) * 0.19 : p < 1.58 ? 1.0304 + (p - 1.16) * (0.5496 / 0.42) : p;
			const u = reduce.matches ? Math.round(p) : pathTime;
			let pose = sample(u).map((x, i) => T.MathUtils.lerp(x, focusPose[i], focus * (1 - ease((Math.abs(u - 1) - 0.19) / 0.17))));
			const [x, y, z, tx, ty, tz, fov] = pose;
			camera.position.set(x, y, z);
			camera.lookAt(tx, ty, tz);
			// Shift the optical center of a full-bleed lens, without changing the path.
			const w = world.clientWidth,
				h = world.clientHeight;
			const A = camera.aspect;
			const frames = compact.matches
				? [
						[0.5, 0.672, 0.84],
						[0.486, 0.342, 0.674],
						[0.494, 0.334, 0.706],
						[0.5, 0.351, 0.698],
						[0.495, 0.305, 0.847]
					]
				: [
						[0.5, 0.677, 1.04],
						[0.5, 0.444, 0.966],
						[0.66, 0.514, 0.731],
						[0.5, 0.397, 0.782],
						[0.342, 0.515, 0.91]
					];
			const k = Math.min(3, Math.floor(u)),
				mix = k === 1 ? ease((u - 1.22) / 0.47) : ease(u - k);
			const [cx, cy, zoom] = frames[k].map((v, j) => T.MathUtils.lerp(T.MathUtils.lerp(v, frames[k + 1][j], mix), [0.5, 0.49, 1][j], focus));
			const safeAspect = compact.matches ? Math.max(0.96 / A, 1.37) : Math.max(1, 1.56 / A);

			camera.fov = (2 * Math.atan((Math.tan((fov * Math.PI) / 360) * safeAspect) / zoom) * 180) / Math.PI;
			camera.setViewOffset(w, h, (0.5 - cx) * w, (0.5 - cy) * h, w, h);
			camera.updateProjectionMatrix();
			doors.forEach((door, i) => {
				door.rotation.y = (i ? -1 : 1) * 1.52 * ease((u - 0.38) / 0.25);
				door.visible = u < 0.89;
			});
			town.visible = u < 0.94;
			if (town.visible) breeze(t / 1000, wind);

			press(clamp((u - 1.58) / 0.42));
			people.forEach((g, i) => (g.rotation.z = animate ? Math.sin(t * 0.00185 + 2.61 * i) * 0.012 : 0));
			gl.setRenderTarget(rt);
			gl.render(scene, camera);
			project(shop, camera, p);
			gl.setRenderTarget(null);
			gl.render(screen, flat);
			if (!document.body.dataset.ready) document.body.dataset.ready = "yes";
		}
		raf = requestAnimationFrame(draw);
	}
	start().catch(e => {
		if (signal.aborted) return;
		console.warn("Using stills", e);
		document.body.dataset.ready = "fallback";
		canvas.hidden = true;
		function fallback() {
			const p = page();
			if (Math.abs(p - 1) > 0.245 && which >= 0) select(-1);
			focus = which === -1 ? 0 : 1;
			ui(p);
			targets.hidden = Math.abs(p - 1) > 0.245 || which >= 0;
			const kind = compact.matches ? "m" : "d";
			const info = stillPositions[kind];
			hits.forEach((b, i) => {
				let [x, y, w, h] = info[i];
				Object.assign(b.style, { left: x + "%", top: y + "%", width: w + "%", height: h + "%" });
			});
			world.style.background = "center/100% 100% no-repeat url(/cafe/preview/" + kind + (which === -1 ? "art" + Math.round(p) : "detail" + which) + ".jpg)";
		}
		fallback();
		on("scroll", fallback);
		on("resize", () => {
			mark();
			fallback();
		});
		mutation = new MutationObserver(fallback);
		mutation.observe(back, { attributes: true, attributeFilter: ["hidden"] });
	});

	return () => {
		controller.abort();
		header.inert = false;
		header.style.translate = "";
		cancelAnimationFrame(raf);
		observer?.disconnect();
		mutation?.disconnect();
		dispose?.();
		resetScene();
		document.body.classList.remove("zoom");
		delete document.body.dataset.ready;
		world.onclick = null;
		back.onclick = null;
	};
}
