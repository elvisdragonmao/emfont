import { bar, batch, box, cup, cyl, G, group, K, L, line, M, P, panel, pi, plant, scene, stroke, text, white } from "./pen.js";
import { chair } from "./shop.js";
function table(g, x, z, r) {
	cyl(g, x, 0.761, z, r, 0.074, P);
	cyl(g, x, 0.702, z, r * 0.9, 0.048, K);
	cyl(g, x, 0.36, z, 0.063, 0.702, K);
	cyl(g, x, 0.037, z, 0.34, 0.074, L);
}
export function readers(atlas) {
	let a = group(scene, 3.77, 0, -5.09, -1.28);
	table(a, 0, 0, 0.684);
	for (const s of [-1, 1]) cup(a, s * 0.386, 0.801, 0.156, 1.19);
	// Each third of the atlas is a separate cutout at the matching seat depth.
	const people = [];
	for (const [i, x, z, height] of [
		[0, -0.94, -0.028, 1.61],
		[1, 0, -0.87, 1.64],
		[2, 0.89, -0.048, 1.57]
	]) {
		// The entire seat (including its front rim) stays behind the cutout.
		if (i === 1) chair(a, x, z - 0.31);
		else {
			const radius = 0.252;
			const stool = group(a, x + Math.sign(x) * 0.061, 0, z - radius - 0.012);
			cyl(stool, 0, 0.256, 0, radius, 0.052, L);
			for (const d of [-1, 1]) bar(stool, [0.182 * d, 0.01, 0], [0.14 * d, 0.24, 0], 0.018);
		}
		const seat = group(a, x, 0.005, z);
		const sprite = panel(
			seat,
			0,
			height / 2,
			0,
			height,
			height,
			(c, H) => {
				const w = atlas.width / 3;
				c.drawImage(atlas, i * w, 0, w, atlas.height, 0, 0, 1000, H);
			},
			null,
			724
		);
		sprite.material.alphaTest = 0.43;
		sprite.material.transparent = false;
		people.push(seat);
	}
	// Speech and motion marks are printed as complete units.
	for (let s of [-1, 1]) {
		let b = group(a, s * 0.784, 1.86, -0.09);
		panel(
			b,
			0,
			0,
			0,
			0.86,
			0.41,
			(c, h) => {
				c.beginPath();
				c.ellipse(500, 198, 478, 183, 0, 0, 2 * pi);
				c.fillStyle = white;
				c.fill();
				c.lineWidth = 6;
				c.stroke();
				let x = s > 0 ? 689 : 289;
				c.beginPath();
				c.moveTo(x - 64, 359);
				c.lineTo(x + 31 * s, 449);
				c.lineTo(x + 44, 359);
				c.fill();
				c.stroke();
				text(c, s < 0 ? "好久不見！" : "再坐一下。", 500, 198, 138, s < 0 ? 3 : 4);
			},
			null,
			384
		);
	}
	let book = group(a, 0.02, 0.815, 0.36, 0.24);
	box(book, 0, 0, 0, 0.34, 0.031, 0.245, L);
	box(book, 0, 0.018, 0, 0.35, 0.008, 0.25, K);
	for (let i = 0; i < 4; i++)
		line(
			book,
			[
				[-0.13, 0.023, -0.065 + i * 0.025],
				[0.085, 0.023, -0.065 + i * 0.025]
			],
			P
		);
	// The visitor's table and a coffee with hand-drawn milk rosetta.
	let end = group(scene, 2.12, 0, -2.42, -0.44);
	table(end, 0, 0, 0.786);
	chair(end, 0, -1.05);
	let pad = group(end, -0.135, 0.811, 0.033, -0.106);
	box(pad, 0, 0.008, 0, 0.861, 0.031, 0.604, K);
	for (let s of [-1, 1]) {
		let sheet = group(pad, 0.207 * s, 0.048, 0);
		sheet.rotation.z = 0.054 * s;
		box(sheet, 0, 0, 0, 0.409, 0.034, 0.565);
		for (let j = 0; j < 5; j++)
			line(
				sheet,
				[
					[-0.2, 0.01 - j * 0.006, 0.284],
					[0.2, 0.01 - j * 0.006, 0.284]
				],
				M
			);
	}
	const page = panel(pad, -0.206, 0.074, 0, 0.397, 0.541, () => {}, white);
	page.rotation.x = -pi / 2;
	page.rotation.y = 0.054;
	page.redraw((c, h) => {
		text(c, "我的故事", 500, 453, 191, 0, 600);
		stroke(c, 183, 641, 817, 641, 2);
		text(c, "EMFONT   /   01", 500, 788, 49, "monospace");
	});
	for (let j = 0; j < 11; j++)
		line(
			pad,
			[
				[0.039, 0.072, -0.225 + j * 0.044],
				[0.374, 0.09, -0.225 + j * 0.044]
			],
			G
		);
	const pencil = group(pad, 0.238, 0.103, 0.014, -0.294);
	cyl(pencil, 0, 0, 0, 0.013, 0.408, K).rotation.x = pi / 2;
	cyl(pencil, 0, 0, 0.208, 0.004, 0.04, P, 0.013).rotation.x = pi / 2;
	for (let z of [-0.155, -0.143]) cyl(pencil, 0, 0, z, 0.014, 0.007, G).rotation.x = pi / 2;
	cup(end, 0.422, 0.799, -0.146, 1.95);
	let foam = panel(
		end,
		0.422,
		1.016,
		-0.146,
		0.242,
		0.242,
		c => {
			c.fillStyle = white;
			for (let j = 0; j < 7; j++)
				for (let s of [-1, 1]) {
					c.beginPath();
					c.ellipse(500 + s * (155 - 13 * j), 257 + j * 76, 179 - 12 * j, 46, s * -0.48, 0, pi * 2);
					c.fill();
				}
			stroke(c, 500, 340, 500, 881, 20, white);
		},
		null,
		384
	);
	foam.rotation.x = -pi / 2;
	plant(end, -0.398, 0.81, -0.442, 0.361);
	batch(end);
	return { people, a, end };
}
