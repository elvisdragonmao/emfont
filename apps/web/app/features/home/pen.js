import * as T from "three";
export { T };
export const P = 0xfbfaf5,
	K = 0x24231f,
	G = 0xdeddd6,
	M = 0x8c8983,
	L = 0xf0eee7;
export const black = "#22221f",
	white = "#fbfaf5",
	pi = Math.PI;
export const scene = new T.Scene();
scene.background = new T.Color(P);
scene.fog = new T.Fog(P, 10, 35);
export function group(parent, x = 0, y = 0, z = 0, yaw = 0) {
	const g = new T.Group();
	g.position.set(x, y, z);
	g.rotation.y = yaw;
	parent.add(g);
	return g;
}
let seed = 2039;
export const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const shapes = new Map(),
	mat = new Map(),
	lines = new Map();
function material(col) {
	if (!mat.has(col))
		mat.set(
			col,
			new T.MeshBasicMaterial({
				color: col,
				polygonOffset: true,
				polygonOffsetFactor: 1,
				polygonOffsetUnits: 2
			})
		);
	return mat.get(col);
}
function pen(col) {
	if (!lines.has(col)) lines.set(col, new T.LineBasicMaterial({ color: col }));
	return lines.get(col);
}
function solid(g, x, y, z, key, make, color, edge) {
	if (!shapes.has(key)) {
		let geo = make();
		shapes.set(key, [geo, new T.EdgesGeometry(geo, 31)]);
	}
	const [geo, edges] = shapes.get(key);
	let m = new T.Mesh(geo, material(color));
	m.position.set(x, y, z);
	g.add(m);
	if (edge !== false) m.add(new T.LineSegments(edges, pen(edge)));
	return m;
}
export function box(g, x, y, z, w, h, d, col = P, edge = K) {
	let m = solid(g, x, y, z, "box", () => new T.BoxGeometry(), col, edge);
	m.scale.set(w, h, d);
	return m;
}
export function cyl(g, x, y, z, r, h, col = P, r2 = r, edge = K, n = 28) {
	let m = solid(g, x, y, z, "c" + n + "_" + r2 / r, () => new T.CylinderGeometry(1, r2 / r, 1, n), col, edge);
	m.scale.set(r, h, r);
	return m;
}
export function line(g, pts, color = K) {
	const geo = new T.BufferGeometry().setFromPoints(pts.map(p => new T.Vector3(...p)));
	const obj = new T.Line(geo, pen(color));
	g.add(obj);
	return obj;
}
export function bar(g, a, b, r = 0.015, color = K) {
	let p = new T.Vector3(...a),
		q = new T.Vector3(...b),
		v = q.clone().sub(p);
	let m = cyl(g, ...p.add(q).multiplyScalar(0.5).toArray(), r, v.length(), color, r, false, 8);
	m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
	return m;
}
export function arc(g, x, y, z, rx, ry, color = K, start = 0, end = pi * 2) {
	return line(
		g,
		Array.from({ length: 49 }, (_, j) => {
			let t = start + ((end - start) * j) / 48;
			return [x + rx * Math.cos(t), y + ry * Math.sin(t), z];
		}),
		color
	);
}
// Collapse static solids and linework in each room to two GPU draws.
// Movable parts and illustrated planes live outside these batches.
export function batch(g) {
	g.updateWorldMatrix(true, true);
	const inv = g.matrixWorld.clone().invert(),
		transform = new T.Matrix4(),
		p = new T.Vector3();
	let pools = [
			{ v: [], c: [] },
			{ v: [], c: [] }
		],
		remove = [];
	g.traverse(o => {
		if (!(o.isMesh || o.isLine) || o.material.map || o.material.transparent) return;
		transform.multiplyMatrices(inv, o.matrixWorld);
		const pool = pools[o.isLine ? 1 : 0],
			{
				index,
				attributes: { position }
			} = o.geometry;
		const color = o.material.color;
		function add(i) {
			p.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(transform);
			pool.v.push(p.x, p.y, p.z);
			pool.c.push(color.r, color.g, color.b);
		}
		for (let i = 0; i < (index || position).count; i++) {
			if (o.isLine && !o.isLineSegments && i > 0) add(i - 1);
			if (!o.isLine || o.isLineSegments || i > 0) add(i);
		}
		remove.push(o);
	});
	remove.forEach(o => o.removeFromParent());
	pools.forEach(({ v, c }, i) => {
		if (!v.length) return;
		const geo = new T.BufferGeometry();
		geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
		geo.setAttribute("color", new T.Float32BufferAttribute(c, 3));
		g.add(
			i
				? new T.LineSegments(geo, new T.LineBasicMaterial({ vertexColors: true }))
				: new T.Mesh(
						geo,
						new T.MeshBasicMaterial({
							vertexColors: true,
							polygonOffset: true,
							polygonOffsetUnits: 2,
							polygonOffsetFactor: 1
						})
					)
		);
	});
}
export const faces = ["Noto Serif TC", "芫荽", "Noto Sans TC", "霞鶩文楷", "jf open 粉圓"];
export function text(c, t, x, y, size, f = 0, w = 500, color = black, max = 980, align = "center") {
	c.fillStyle = color;
	c.textAlign = align;
	c.textBaseline = "middle";
	c.font = w + " " + size + "px " + (typeof f === "number" ? "F" + f + ",serif" : f);
	c.fillText(t, x, y, max);
}
export function stroke(c, x, y, u, v, w = 3, col = black) {
	c.beginPath();
	c.moveTo(x, y);
	c.lineTo(u, v);
	c.strokeStyle = col;
	c.lineWidth = w;
	c.stroke();
}
export function panel(g, x, y, z, w, h, paint, bg = white, pixels = 640) {
	const b = document.createElement("canvas");
	b.width = pixels;
	b.height = Math.round((pixels * h) / w);
	const c = b.getContext("2d"),
		tex = new T.CanvasTexture(b);
	tex.colorSpace = T.SRGBColorSpace;
	tex.anisotropy = 4;
	const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide, transparent: !bg, alphaTest: bg ? 0 : 0.3 }));
	m.position.set(x, y, z);
	g.add(m);
	m.redraw = (fn = paint) => {
		c.save();
		c.scale(pixels / 1000, pixels / 1000);
		let H = (h / w) * 1000;
		c.clearRect(0, 0, 1000, H);
		if (bg) {
			c.fillStyle = bg;
			c.fillRect(0, 0, 1000, H);
		}
		c.strokeStyle = black;
		c.fillStyle = black;
		fn(c, H);
		c.restore();
		tex.needsUpdate = true;
	};
	m.redraw();
	return m;
}
export function sign(g, x, y, z, w, h, str, f = 0, dark = false, vertical = false, pixels = 512) {
	box(g, x, y, z, w, h, 0.075, dark ? K : P);
	let fg = dark ? white : black;
	return panel(
		g,
		x,
		y,
		z + 0.041,
		w * 0.97,
		h * 0.96,
		(c, H) => {
			if (vertical) [...str].forEach((s, i) => text(c, s, 500, ((i + 0.53) * H) / str.length, Math.min((H / str.length) * 0.91, 845), f, 850, fg));
			else text(c, str, 500, H * 0.49, H * 0.81, f, 850, fg, 920);
		},
		dark ? black : white,
		vertical ? 192 : pixels
	);
}
export function hatch(g, x, y, z, w, h, n = 12) {
	for (let i = 0; i < n; i++) {
		let u = x + (w * i) / n;
		line(
			g,
			[
				[u, y, z],
				[u + 0.04 + rnd() * 0.06, y + h * (0.7 + 0.3 * rnd()), z]
			],
			M
		);
	}
}
export function plant(g, x, y, z, k = 1, layers = 1) {
	let a = group(g, x, y, z);
	a.scale.setScalar(k);
	cyl(a, 0, 0.2, 0, 0.235, 0.39, L, 0.16);
	cyl(a, 0, 0.39, 0, 0.26, 0.075, P);
	cyl(a, 0, 0.43, 0, 0.22, 0.02, K);
	const stems = Array.from({ length: layers }, () => group(a, 0, 0.4, 0));
	for (let i = 0; i < 32; i++) {
		const stem = stems[i % layers];
		let t = rnd() * pi * 2,
			h = 0.39 + rnd() * 0.71,
			spread = 0.15 + rnd() * 0.43,
			dx = Math.cos(t) * spread,
			dz = Math.sin(t) * spread;
		let p = [dx * 0.5, 0.04 + h * 0.77, dz * 0.5],
			e = [dx, 0.02 + h * 0.9, dz];
		line(stem, [[0, 0, 0], p, e]);
		const leaf = group(stem, ...p, -t);
		const hue = i % 4 === 2 ? P : K;
		const obj = cyl(leaf, 0.057, 0.073, 0, 0.052, 0.189, hue, 0.004, K, 6);
		obj.rotation.z = -0.77;
		obj.scale.z *= 0.5;
		const tip = cyl(leaf, 0.185, 0.203, 0, 0.002, 0.177, hue, 0.052, K, 6);
		tip.rotation.z = -0.77;
		tip.scale.z *= 0.5;
		line(
			leaf,
			[
				[0, 0, 0.015],
				[0.199, 0.227, 0.016]
			],
			hue === K ? G : K
		);
	}
	return stems;
}
export function cup(g, x, y, z, k = 1, filled = true) {
	let a = group(g, x, y, z);
	a.scale.setScalar(k);
	cyl(a, 0, 0.009, 0, 0.114, 0.018, P, 0.09);
	cyl(a, 0, 0.061, 0, 0.078, 0.086, P, 0.052);
	cyl(a, 0, 0.106, 0, 0.071, 0.004, filled ? K : P);
	for (let j = 0; j < 4; j++) arc(a, 0.081, 0.066 + j * 0.001, 0, 0.028, 0.026 - j * 0.002, K, -pi * 0.66, pi * 0.66);
	return a;
}

export function resetScene() {
	scene.traverse(o => {
		o.geometry?.dispose();
		o.material?.map?.dispose();
		o.material?.dispose();
	});
	scene.clear();
	shapes.clear();
	mat.clear();
	lines.clear();
	seed = 2039;
}
