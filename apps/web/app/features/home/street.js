import { G, K, L, M, P, T, arc, bar, batch, box, cyl, group, hatch, line, pi, plant, rnd, scene, sign, stroke, text, white } from "./pen.js";
function windows(g, x, y, z, w, h, n = 4, inside = false) {
	box(g, x, y, z, w, h, 0.06, K);
	for (let j = 0; j < n; j++) {
		let a = x - w / 2 + ((j + 0.5) * w) / n;
		box(g, a, y, z + 0.04, w / n - 0.065, h - 0.1, 0.04, inside ? P : L);
		box(g, a, y + 0.21 * h, z + 0.08, w / n, 0.045, 0.05, K);
		for (let k = 0; k < 5; k++)
			line(
				g,
				[
					[a - (w / n) * 0.41 + 0.04 * k, y - h * 0.47, z + 0.066],
					[a + (w / n) * 0.15 + 0.04 * k, y - h * 0.15 + 0.07 * rnd(), z + 0.066]
				],
				M
			);
	}
	box(g, x, y - h * 0.5, z + 0.1, w + 0.14, 0.08, 0.28);
}
function bike(g, x, z, angle) {
	const a = group(g, x, 0, z, angle);
	for (let dx of [-0.63, 0.63]) {
		for (let j = 0; j < 4; j++) arc(a, dx, 0.388, 0, 0.38 - j * 0.009, 0.38 - j * 0.009);
		for (let j = 0; j < 18; j++)
			line(
				a,
				[
					[dx, 0.388, 0],
					[dx + 0.35 * Math.cos((j * pi) / 9), 0.388 + 0.35 * Math.sin((j * pi) / 9), 0]
				],
				M
			);
	}
	let pts = [
		[-0.63, 0.39, 0],
		[-0.14, 0.39, 0],
		[0.42, 0.94, 0],
		[-0.3, 0.94, 0],
		[-0.63, 0.39, 0]
	];
	pts.forEach((p, j) => j && bar(a, pts[j - 1], p, 0.022));
	bar(a, [0.63, 0.39, 0], [0.35, 1.19, 0], 0.026);
	bar(a, [-0.14, 0.39, 0], [-0.34, 1.08, 0], 0.023);
	box(a, -0.36, 1.09, 0, 0.3, 0.062, 0.16, K);
	bar(a, [0.35, 1.19, -0.19], [0.35, 1.19, 0.19], 0.019);
	arc(a, -0.14, 0.39, 0.05, 0.109, 0.109);
	box(a, 0.68, 1.02, 0, 0.4, 0.29, 0.32);
	for (let j = 0; j < 9; j++)
		line(a, [
			[0.5 + j * 0.042, 0.88, 0.165],
			[0.5 + j * 0.042, 1.16, 0.165]
		]);
}
function air(g, x, y) {
	box(g, x, y, 0.28, 1.12, 0.76, 0.5);
	let z = 0.535;
	for (let r = 0.075; r < 0.35; r += 0.035) arc(g, x - 0.16, y, z, r, r);
	for (let i = 0; i < 9; i++)
		line(g, [
			[x + 0.24, y - 0.25 + 0.06 * i, z],
			[x + 0.5, y - 0.25 + 0.06 * i, z]
		]);
}
function facade(g, i, sidewalkPlant) {
	let name = ["朝日寫真館", "日和書店", "青葉花室", "小野食堂", "風見理髮", "新生印刷社", "海風冰室", "三日菓子"][i],
		f = [0, 2, 3, 1, 0, 2, 4, 1][i],
		h = 7.4 + rnd() * 3.6;
	box(g, 0, h / 2, -1.02, 5.78, h, 2, P);
	box(g, 0, h, 0, 5.84, 0.19, 0.45);
	box(g, 0, 3.98, 0, 5.81, 0.16, 0.58);
	for (let u = 0; u < 2; u++) {
		let y = 5.27 + u * 2.37;
		if (y > h - 0.72) break;
		windows(g, 0, y, 0, 4.82, 1.67, 6);
		if ((u + i) % 2) {
			box(g, 0, y - 0.86, 0.34, 5.3, 0.13, 0.8);
			box(g, 0, y + 0.04, 0.73, 5.26, 0.04, 0.04, K);
			for (let j = -14; j < 15; j++) box(g, j * 0.18, y - 0.42, 0.73, 0.019, 0.87, 0.019, K, false);
		} else air(g, -1.86, y - 0.24);
	}
	windows(g, 0, 1.36, 0, 5.48, 2.76, 5, true);
	for (let s of [-1, 1]) {
		box(g, 2.78 * s, h / 2, 0.07, 0.14, h, 0.23);
		cyl(g, 2.54 * s, h / 2, 0.17, 0.043, h, G);
	}
	sign(g, 0, 3.39, 0.08, 5.27, 0.92, name, f, i % 3 === 1);
	const side = group(g, 1.6, 0, 0.89, i < 4 ? -pi / 2 : pi / 2);
	sign(side, 0, 4.23, 0, 0.88, 3.26, name, f, i % 3 === 0, true);
	for (let y of [2.86, 5.64]) box(g, 1.6, y, 0.45, 0.06, 0.06, 0.9, K);
	for (let j = 0; j < 15; j++) {
		let x = -2.55 + j * 0.364;
		let col = j % 2 && i % 2 ? K : L;
		box(g, x, 2.65, 0.55, 0.365, 0.045, 1.21, col).rotation.x = 0.24;
		box(g, x, 2.387, 1.12, 0.365, 0.27, 0.045, col);
	}
	if (i % 2 === 0) sidewalkPlant(g, 1.94, 0.1, 1.15, 0.82);
}
function pole(g, x, z) {
	cyl(g, x, 3.82, z, 0.074, 7.64, G, 0.108);
	for (let y of [4.48, 6.15, 6.91, 7.43]) {
		box(g, x, y, z, 1.13, 0.06, 0.09, K);
		for (let a of [-0.46, 0.32, 0.49]) {
			cyl(g, x + a, y + 0.095, z, 0.047, 0.155);
			const points = [];
			for (let j = 0; j <= 28; j++) {
				let t = j / 28;
				points.push([x + a + t * 0.05, y + 0.16 - (0.34 + rnd() * 0.012 + y * 0.065) * Math.sin(pi * t), z + 9.9 * t]);
			}
			line(g, points);
		}
	}
	box(g, x, 3.2, z + 0.15, 0.32, 0.63, 0.17);
	for (let j = 0; j < 10; j++) cyl(g, x, 1.1 + 0.085 * j, z, 0.11, 0.085, j % 2 ? K : P);
}
export function outside() {
	const town = group(scene),
		foliage = new T.Group();
	// Keep two interleaved sets of stems per pot out of the static street batch.
	function sidewalkPlant(parent, x, y, z, scale) {
		for (const stems of plant(parent, x, y, z, scale, 2)) {
			foliage.attach(stems);
			stems.rotation.reorder("ZXY");
			batch(stems);
		}
	}
	box(town, 0, -0.095, 10, 29, 0.18, 25);
	for (let side of [-1, 1]) {
		let row = group(town, side * 5.8, 0, 0, (-side * pi) / 2);
		for (let i = 0; i < 4; i++) {
			let a = group(row, side * (3.25 + 5.82 * i), 0, 0);
			facade(a, i + (side === 1 ? 4 : 0), sidewalkPlant);
		}
		box(town, side * 4.7, 0.045, 11, 2.22, 0.09, 22, L);
		for (let j = 0; j < 36; j++)
			line(
				town,
				[
					[side * 3.6, 0.099, 0.7 * j],
					[side * 5.78, 0.099, 0.7 * j]
				],
				M
			);
		for (let j = 0; j < 95; j++) {
			let a = side * (3.12 + rnd() * 0.43),
				b = 1.2 + rnd() * 17;
			line(
				town,
				[
					[a, 0.004, b],
					[a + 0.006, 0.004, b + rnd() * 0.47]
				],
				M
			);
		}
		for (let z of [1.7, 11.6]) pole(town, side * 3.84, z);
		for (let z = 1; z < 19; z += 2.5) box(town, side * 3, 0.001, z, 0.066, 0.005, 1.22, G, false);
		for (let y of [5.5, 6.57, 7.2]) {
			let pts = [];
			for (let j = 0; j <= 48; j++) {
				let t = j / 48;
				pts.push([side * (3.86 - 7.72 * t), y - 0.96 * Math.sin(t * pi) + t * 0.37, 1.7 + t * 9.9]);
			}
			line(town, pts);
		}
	}
	for (let side of [-1, 1]) {
		for (let j = 0; j < 9; j++) {
			let x = side * (2.26 + 0.14 * j);
			for (let k = 0; k < 3; k++) {
				let z = 4.96 + k * 5.1 + j * 0.085;
				line(
					town,
					[
						[x, 0.004, z],
						[x + side * 0.35, 0.004, z + 0.25]
					],
					G
				);
			}
		}
	}
	for (let j = 0; j < 75; j++) {
		let x = 6 * rnd() - 3,
			z = 1.5 + rnd() * 12;
		line(
			town,
			[
				[x, 0.002, z],
				[x + rnd() * 0.12, 0.002, z + 0.024]
			],
			G
		);
	}
	let drain = group(town, -0.72, 0.002, 7.3);
	drain.rotation.x = -pi / 2;
	for (let i = 0; i < 4; i++) arc(drain, 0, 0, 0, 0.42 - 0.022 * i, 0.42 - 0.022 * i, M);
	for (let i = -7; i <= 7; i++) {
		let w = Math.sqrt(0.114 - (i * 0.044) ** 2);
		line(
			drain,
			[
				[-w, i * 0.044, 0],
				[w, i * 0.044, 0]
			],
			M
		);
	}
	bike(town, -3.26, 4.2, 1.31);
	bike(town, 3.04, 1.33, -0.49);
	// Front elevation. The doorway is open to the same interior the camera enters.
	box(town, 0, 6.15, -0.12, 11.8, 5.08, 0.25);
	for (let x of [-3.75, 0, 3.75]) windows(town, x, 6.66, 0.08, 3.24, 2.44, 4);
	box(town, 0, 8.7, 0, 12, 0.18, 0.46);
	box(town, 0, 5.23, 0.21, 11.65, 0.15, 0.82);
	for (let i = -27; i < 28; i++) box(town, i * 0.21, 5.68, 0.62, 0.023, 0.92, 0.023, K, false);
	box(town, 0, 6.13, 0.62, 11.63, 0.07, 0.07, K);
	sign(town, 0, 4.38, 0.09, 7.36, 1.25, "字 裡 行 間", 0);
	for (let s of [-1, 1]) {
		box(town, s * 5, 4.39, 0.02, 2.28, 1.35, 0.14);
		hatch(town, s * 4.87 - 0.68, 3.86, 0.1, 1.3, 0.73, 23);
		box(town, s * 3.44, 1.81, 0, 4.5, 3.62, 0.11, P);
		windows(town, s * 3.32, 1.79, 0.08, 3.86, 2.54, 4);
		for (let x of [1.19, 5.47]) box(town, s * x, 1.8, 0.16, 0.22, 3.59, 0.34, K);
		sidewalkPlant(town, s * 1.75, 0, 0.92, 1.22);
		sidewalkPlant(town, s * 4.43, 0.09, 0.72, 1.47);
	}
	box(town, 0, 3.34, 0.14, 2.28, 0.61, 0.22, K);
	sign(town, 0, 3.36, 0.26, 2.21, 0.46, "C A F É", 2, true);
	for (let j = -15; j <= 15; j++) {
		let x = j * 0.36,
			col = j % 2 ? P : K;
		box(town, x, 3.56, 0.81, 0.36, 0.06, 1.74, col).rotation.x = 0.235;
		box(town, x, 3.21, 1.65, 0.36, 0.31, 0.05, col);
	}
	// Two leaves open ahead of the camera.
	let doors = [];
	for (let s of [-1, 1]) {
		let door = group(scene, s * 1.09, 0, 0.04);
		doors.push(door);
		const x = -s * 0.54;
		box(door, x, 0.41, 0, 1.08, 0.82, 0.095, L);
		for (let dx of [0, -s * 1.04]) box(door, dx, 1.5, 0, 0.07, 3, 0.09, K);
		for (let y of [0.84, 2.44, 2.98]) box(door, x, y, 0, 1.08, 0.08, 0.096, K);
		box(door, -s * 0.92, 1.26, 0.11, 0.048, 0.49, 0.08, K);
		if (s === 1) sign(door, x, 1.79, 0.071, 0.77, 0.3, "營業中", 1, false);
		batch(door);
	}
	const board = group(town, -2.1, 0, 2.1, 0.24);
	for (let s of [-1, 1]) box(board, s * 0.41, 0.72, 0, 0.045, 1.48, 0.06, K).rotation.x = -0.14;
	sign(board, 0, 0.86, 0.12, 0.86, 1.14, "", 0, true).redraw((c, H) => {
		text(c, "本日手沖", 500, 210, 181, 1, 400, white);
		text(c, "COFFEE", 500, 435, 122, 2, 800, white);
		c.strokeStyle = white;
		c.lineWidth = 11;
		c.beginPath();
		c.arc(470, 730, 214, 0, pi);
		c.closePath();
		c.stroke();
		c.beginPath();
		c.arc(700, 784, 63, -pi / 2, pi / 2);
		c.stroke();
		stroke(c, 198, 988, 769, 988, 9, white);
		text(c, "OPEN  10 — 19", 500, 1160, 82, 2, 500, white);
	});
	batch(town);
	town.add(foliage);
	function breeze(time, strength) {
		foliage.children.forEach(({ position, rotation }, i) => {
			const wave = time - position.x * 0.21 - position.z * 0.12;
			const flutter = Math.sin(2.73 * wave + i * 1.7);
			rotation.z = strength * (0.079 * Math.sin(1.42 * wave) + 0.033 * flutter);
			rotation.x = strength * 0.034 * Math.sin(1.9 * wave + i);
		});
	}
	return { town, doors, breeze };
}
