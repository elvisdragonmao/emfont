import { G, K, L, M, P, T, arc, bar, batch, black, box, cup, cyl, group, line, panel, pi, plant, rnd, scene, sign, stroke, text, white } from "./pen.js";
export function chair(g, x, z, yaw = 0) {
	const a = group(g, x, 0, z, yaw);
	cyl(a, 0, 0.445, 0, 0.294, 0.069, L);
	for (let s of [-1, 1]) {
		for (let d of [-1, 1]) bar(a, [0.2 * s, 0.01, 0.2 * d], [0.149 * s, 0.43, 0.149 * d], 0.022);
		bar(a, [0.19 * s, 0.44, -0.19], [0.21 * s, 0.91, -0.26]);
	}
	box(a, 0, 0.828, -0.245, 0.542, 0.157, 0.044);
}
function lamp(g, x, z, h) {
	cyl(g, x, 4.22 - h / 2, z, 0.012, h, K);
	cyl(g, x, 4.18 - h, z, 0.088, 0.207, K);
	cyl(g, x, 4.03 - h, z, 0.098, 0.19, K, 0.345);
	cyl(g, x, 3.94 - h, z, 0.336, 0.03, P);
}
function shelves(g, x, z) {
	for (let j = 0; j < 3; j++) {
		let y = 1.13 + j * 0.57;
		box(g, x, y, z, 2.4, 0.066, 0.42, K);
		for (let i = -4; i <= 4; i++) {
			const a = x + i * 0.24;
			if (j === 0) cup(g, a, y + 0.035, z);
			else {
				let h = 0.28 + rnd() * 0.16;
				cyl(g, a, y + 0.04 + h / 2, z, 0.092, h, i % 3 ? P : L);
				cyl(g, a, y + h + 0.045, z, 0.099, 0.04, K);
				box(g, a, y + 0.22, z + 0.09, 0.129, 0.114, 0.009, P);
			}
		}
	}
}
export function room() {
	let a = group(scene);
	box(a, 0, -0.068, -5.6, 11.84, 0.13, 11.2);
	box(a, 0, 4.23, -5.6, 11.8, 0.1, 11.2);
	for (let i = -13; i <= 13; i++) {
		line(
			a,
			[
				[i * 0.441, 0.001, 0],
				[i * 0.441, 0.001, -11.18]
			],
			G
		);
		for (let j = 0; j < 3; j++) {
			let z = -0.45 - j * 3.65 - rnd() * 2.26;
			line(
				a,
				[
					[i * 0.441, 0.002, z],
					[(i + 1) * 0.441, 0.002, z]
				],
				G
			);
		}
	}
	for (let z = -1; z > -11; z -= 2.3) box(a, 0, 4.09, z, 11.8, 0.16, 0.18, L);
	for (let s of [-1, 1]) {
		let wall = group(a, s * 5.85, 0, -5.6, (-s * pi) / 2);
		box(wall, 0, 2.1, 0, 11.2, 4.21, 0.14);
		box(wall, 0, 0.55, 0.11, 11.2, 1.1, 0.08, L);
		for (let j = -21; j <= 21; j++) box(wall, j * 0.26, 0.55, 0.16, 0.013, 1.1, 0.018, M, false);
		for (let j = -1; j <= 1; j++) {
			box(wall, j * 3.42, 2.43, 0.11, 2.95, 2.53, 0.06, L);
			for (let i = -2; i <= 2; i++) box(wall, j * 3.42 + i * 0.69, 2.43, 0.18, 0.036, 2.51, 0.075);
			box(wall, j * 3.42, 2.94, 0.19, 2.92, 0.045, 0.064);
			for (let k = 0; k < 18; k++) {
				let x = j * 3.42 - 1.36 + k * 0.15;
				line(
					wall,
					[
						[x, 3.08, 0.154],
						[x + 0.14, 3.22 + rnd() * 0.33, 0.154]
					],
					M
				);
			}
			for (let k = 0; k < 5; k++) {
				let x = j * 3.42 - 0.94 + k * 0.46;
				for (let j2 = 0; j2 < 3; j2++)
					line(
						wall,
						[
							[x + j2 * 0.043, 1.45, 0.155],
							[x + 0.24 + j2 * 0.046, 1.77 + rnd() * 0.22, 0.155]
						],
						G
					);
			}
			box(wall, j * 3.42, 1.17, 0.21, 3.08, 0.08, 0.26);
		}
	}
	box(a, 0, 2.09, -10.7, 11.75, 4.2, 0.16);
	for (let i = -18; i <= 18; i++)
		line(
			a,
			[
				[i * 0.31, 0.1, -10.61],
				[i * 0.31, 2.33, -10.61]
			],
			G
		);
	for (let i = 1; i <= 9; i++)
		line(
			a,
			[
				[-5.77, 0.267 * i, -10.61],
				[5.77, 0.267 * i, -10.61]
			],
			G
		);
	shelves(a, -3.49, -10.32);
	shelves(a, 0.014, -10.32);
	box(a, -1.64, 0.57, -7.34, 7.63, 1.14, 1.2, L);
	for (let j = 0; j < 52; j++) box(a, -5.37 + j * 0.146, 0.51, -6.72, 0.065, 0.96, 0.046);
	box(a, -1.64, 1.063, -7.34, 7.88, 0.09, 1.47, K);
	box(a, -1.64, 1.139, -7.34, 7.93, 0.062, 1.51, P);
	for (let i = 0; i < 4; i++) {
		let x = -4.73 + i * 0.61;
		cyl(a, x, 1.4, -6.95, 0.214, 0.456, L);
		cyl(a, x, 1.64, -6.95, 0.223, 0.041, K);
		sign(a, x, 1.394, -6.73, 0.302, 0.17, ["淺焙", "中焙", "深焙", "特選"][i], 0, false, false, 192);
	}
	for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cup(a, 1 + i * 0.24, 1.17 + j * 0.107, -7.11);
	plant(a, 1.93, 1.17, -7.02, 0.53);
	plant(a, 5.04, 0, -8.45, 1.73);
	plant(a, -5, 0, -4.83, 1.74);
	plant(a, 2.76, 0, -8.64, 1.05);
	plant(a, 5.25, 0, -2.94, 1.4);
	for (let x of [-4.67, -3.26, 1.64]) lamp(a, x, -7.45, 1.04);
	for (let z of [-3, -5.7]) lamp(a, 3.79, z, 1.44);
	lamp(a, -4.5, -3, 1.38);
	// Print, blackboard, pinned notice and a projecting directional sign.
	let art = group(a, -3.11, 0, -5.56, 0.173);
	box(art, 0, 2.33, 0, 2.14, 2.91, 0.024, K);
	const poster = panel(art, 0, 2.33, 0.014, 2.1, 2.87, (c, H) => {
		text(c, "春 日", 500, 228, 302, 0, 880);
		text(c, "珈琲音樂會", 503, 476, 166, 0, 700);
		c.beginPath();
		c.arc(507, 822, 242, 0, Math.PI * 2);
		c.fill();
		for (let j = 0; j < 29; j++) {
			c.beginPath();
			c.moveTo(85, 833 + j * 10);
			c.bezierCurveTo(285, 546 + j * 18, 682, 1261 - j * 17, 939, 785 + j * 11);
			c.lineWidth = 4;
			c.strokeStyle = j % 2 ? black : white;
			c.stroke();
		}
		text(c, "週六　午後三點", 500, 1239, 69, 0, 600);
	});
	for (let s of [-1, 1]) bar(art, [s * 0.67, 3.8, 0], [s * 0.67, 4.19, 0], 0.008);
	box(a, -0.83, 2.96, -9.97, 4.03, 2.14, 0.1, K);
	const menu = panel(
		a,
		-0.83,
		2.96,
		-9.91,
		3.93,
		2.04,
		(c, H) => {
			text(c, "咖 啡 與 甜 點", 500, 84, 85, 1, 400, white);
			stroke(c, 52, 155, 948, 155, 2, white);
			["手沖咖啡", "濃縮咖啡", "拿鐵", "焦糖布丁", "海鹽奶茶", "冰美式"].forEach((s, i) => {
				let x = i < 3 ? 55 : 547,
					y = 225 + (i % 3) * 107;
				text(c, s, x, y, 60, 1, 400, white, 312, "left");
				text(c, [160, 90, 130, 100, 120, 110][i], x + 382, y, 46, 1, 400, white, 120, "right");
			});
		},
		black,
		1024
	);
	let note = group(a, 1.78, 0, -6.52, -0.26);
	box(note, 0, 1.85, 0, 1.01, 1.35, 0.04);
	const notice = panel(note, 0, 1.85, 0.025, 0.996, 1.338, (c, H) => {
		text(c, "公 告", 500, 190, 232, 3);
		stroke(c, 101, 376, 902, 376);
		["店內低消", "一杯飲品", "歡迎閱讀"].forEach((s, i) => text(c, s, 500, 569 + i * 225, 166, 3));
	});
	box(note, 0, 2.51, 0.033, 0.31, 0.12, 0.02, G);
	box(a, 4.06, 1.36, -10.42, 1.77, 2.72, 0.19, L);
	box(a, 4.64, 1.22, -10.29, 0.05, 0.34, 0.1, K);
	const wc = sign(a, 3.42, 2.93, -7.28, 1.79, 0.657, "廁所 →", 4, true);
	for (let s of [-1, 1]) bar(a, [3.42 + s * 0.6, 3.11, -7.28], [3.42 + s * 0.6, 4.19, -7.28], 0.009);
	for (let i = 0; i < 3; i++) {
		let x = -4.45 + i * 1.42;
		chair(a, x, -2.94, pi);
		chair(a, x, -4.23);
	}
	box(a, -3.21, 0.789, -3.63, 4.01, 0.084, 0.93);
	for (let s of [-1, 1]) box(a, -3.19 + 1.82 * s, 0.38, -3.63, 0.09, 0.76, 0.83);
	batch(a);
	return [poster, menu, notice, wc];
}
export function espresso() {
	let root = group(scene, -1.32, 1.17, -7.17),
		g = group(root);
	box(g, 0, 0.066, 0, 1.39, 0.132, 0.86, K);
	box(g, 0, 0.142, 0.166, 1.35, 0.043, 0.58);
	for (let j = 0; j < 38; j++) box(g, -0.625 + j * 0.034, 0.166, 0.16, 0.012, 0.008, 0.52, K, false);
	box(g, 0, 0.687, -0.298, 1.29, 1.156, 0.261, L);
	for (let s of [-1, 1]) {
		box(g, s * 0.602, 0.655, -0.12, 0.12, 1.136, 0.53);
		box(g, s * 0.548, 0.996, 0.074, 0.223, 0.536, 0.54);
		const dial = group(g, s * 0.55, 1.09, 0.365);
		cyl(dial, 0, 0, 0, 0.099, 0.041).rotation.x = pi / 2;
		arc(dial, 0, 0, 0.024, 0.082, 0.082);
		for (let i = -6; i <= 6; i++) {
			let a = i * 0.295;
			line(dial, [
				[0.064 * Math.sin(a), 0.064 * Math.cos(a), 0.026],
				[0.079 * Math.sin(a), 0.079 * Math.cos(a), 0.026]
			]);
		}
		if (s < 0)
			line(dial, [
				[0, 0, 0.026],
				[0.041, 0.032, 0.026]
			]);
		cyl(dial, 0, -0.225, 0, 0.059, 0.075, K).rotation.x = pi / 2;
		bar(g, [s * 0.557, 0.73, 0.23], [s * 0.611, 0.439, 0.27], 0.025);
		bar(g, [s * 0.611, 0.439, 0.27], [s * 0.547, 0.279, 0.29], 0.016);
	}
	box(g, 0, 1.288, 0, 1.38, 0.098, 0.765);
	for (let i = -2; i <= 2; i++) cup(g, i * 0.216, 1.34, -0.023, 0.98);
	box(g, 0, 1.166, 0.115, 0.854, 0.188, 0.502, K);
	sign(g, 0, 1.166, 0.346, 0.64, 0.128, "emfont", 0, true);
	for (let s of [-1, 1]) cyl(g, s * 0.367, 0.832, 0.214, 0.028, 0.488, K);
	cyl(g, 0, 0.605, 0.205, 0.325, 0.077, G);
	cyl(g, 0, 0.527, 0.205, 0.29, 0.109, P, 0.19);
	cyl(g, 0, 0.449, 0.205, 0.051, 0.06, K);
	bar(g, [0.204, 0.563, 0.29], [0.715, 0.563, 0.504], 0.042, K);
	cup(g, 0, 0.177, 0.205, 1.91, false);
	const brew = cyl(root, 0, 0.388, 0.205, 0.133, 0.003, K, 0.133, false, 40);
	const needle = group(root, 0.55, 1.09, 0.397);
	bar(needle, [0, 0, 0], [0.052, 0, 0], 0.003);
	batch(needle);
	for (let j = 0; j < 9; j++) {
		line(
			g,
			[
				[-0.566 + j * 0.02, 0.186, 0.436],
				[-0.565 + j * 0.02, 0.186, 0.42]
			],
			M
		);
	}
	for (let s of [-1, 1]) {
		for (let j = 0; j < 5; j++)
			line(
				g,
				[
					[s * (0.507 + j * 0.017), 0.255, 0.151],
					[s * (0.507 + j * 0.017), 0.657, 0.151]
				],
				M
			);
	}
	const press = group(root),
		liquid = group(root);
	cyl(press, 0, 0, 0.205, 0.323, 0.06, K);
	cyl(press, 0, 0.241, 0.205, 0.075, 0.447, G);
	cyl(liquid, 0, 0, 0.205, 0.009, 1, K);
	// Separate grains keep their own aspect ratio throughout extraction.
	const glyphs = Array.from("讓好字型走進更多人的故事每一個字都值得被好好看見網頁文字表達心意");
	const grains = Array.from({ length: 48 }, (_, i) => ({
		glyph: glyphs[(i * 11) % glyphs.length],
		f: i % 5,
		x: 68 + (i % 8) * 123 + (rnd() - 0.5) * 40,
		y: 52 + Math.floor(i / 8) * 94 + (rnd() - 0.5) * 35,
		tilt: (rnd() - 0.5) * 0.78,
		lag: rnd() * 0.27,
		angle: rnd() * pi * 2
	}));
	const letters = panel(root, 0, 0.844, 0.238, 0.645, 0.382, () => {}, null, 512);
	const steam = panel(root, 0.049, 0.427, 0.312, 0.321, 0.167, () => {}, null, 256);
	const full = 30,
		subset = 0.27;
	let tent = group(g, 1.18, 0.373, 0.314, -0.155);
	tent.rotation.x = -0.184;
	box(tent, 0, 0, 0, 0.88, 0.737, 0.025);
	panel(tent, 0, 0, 0.014, 0.868, 0.726, (c, H) => {
		text(c, "網頁字型大小", 74, 113, 93, 2, 800, black, 832, "left");
		stroke(c, 76, 214, 924, 214);
		["整套字型", "頁面用字"].forEach((t, i) => {
			let y = 319 + i * 218;
			text(c, t, 74, y, 63, 2, 550, black, 402, "left");
			text(c, (i ? subset.toFixed(2) : full) + " MB", 924, y, 78, 2, 800, black, 462, "right");
			c.fillStyle = "#e3e1da";
			c.fillRect(76, y + 61, 848, 48);
			c.fillStyle = black;
			c.fillRect(76, y + 61, 848 * (i ? subset / full : 1), 48);
		});
		text(c, "資料量示意　／　減少 " + ((1 - subset / full) * 100).toFixed(1) + "%", 76, 759, 45, 2, 400, black, 840, "left");
	});
	batch(g);
	batch(press);
	batch(liquid);
	let last = -1;
	const ease = t => {
		const u = T.MathUtils.clamp(t, 0, 1);
		return u * u * (3 - 2 * u);
	};
	return t => {
		if (t === last) return;
		last = t;
		const pressure = ease(t / 0.86);
		press.position.y = 1.058 - 0.31 * pressure;
		press.scale.y = 0.13 + 0.76 * pressure;
		needle.rotation.z = 2.64 - 2.58 * ease(t / 0.7) + 0.83 * ease((t - 0.7) / 0.3);
		letters.redraw((c, H) => {
			for (const grain of grains) {
				let k = ease((t - grain.lag) / 0.61),
					settle = ease((t - grain.lag * 0.6) / 0.78);
				let x = 500 + (grain.x - 500) * (1 - 0.84 * k) + Math.sin(grain.angle + t * 7) * 61 * Math.sin(k * pi);
				let y = (1 - settle) * grain.y + settle * (H - 48) + Math.sin(grain.angle + t * 9) * 21 * Math.sin(k * pi);
				c.save();
				c.translate(x, y);
				c.rotate(grain.tilt + Math.sin(k * pi) * grain.angle * 0.48);
				c.globalAlpha = 1 - ease((k - 0.74) / 0.26);
				text(c, grain.glyph, 0, 0, 86 * (1 - k * 0.7), grain.f, grain.f === 2 ? 800 : 500);
				c.restore();
			}
		});
		const flow = ease((t - 0.51) / 0.16) * (1 - ease((t - 0.84) / 0.13));
		liquid.scale.y = 0.052 * flow + 0.0001;
		liquid.position.y = 0.42 - liquid.scale.y * 0.5 - 0.052 * ease((t - 0.84) / 0.13);
		liquid.visible = flow > 0.01;
		const pool = ease((t - 0.58) / 0.35);
		brew.visible = pool > 0.002;
		brew.scale.x = brew.scale.z = 0.133 * Math.sqrt(pool);
		steam.visible = t > 0.71;
		if (steam.visible)
			steam.redraw((c, H) => {
				let up = ease((t - 0.71) / 0.29);
				for (let j = 0; j < 2; j++) {
					c.beginPath();
					for (let i = 0; i <= 60; i++) {
						const u = i / 60;
						c.lineTo(49 + j * 768 + 39 * Math.sin(u * 6 + j * 2 + t * 9), H - u * up * (j ? 410 : 306));
					}
					c.globalAlpha = 0.68 * up;
					c.lineWidth = 7;
					c.stroke();
				}
			});
	};
}
