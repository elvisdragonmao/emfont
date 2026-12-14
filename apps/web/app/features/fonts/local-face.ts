// Keep the selected font in this tab only. Project metadata persists separately.
const previews = new Map<string, FontFace>();
export async function previewFont(id: string, file?: File) {
	const face = file ? new FontFace("project-" + id, await file.arrayBuffer()) : null;
	if (face) await face.load();
	const previous = previews.get(id);
	if (previous) document.fonts.delete(previous);
	previews.delete(id);
	if (!face) return;
	document.fonts.add(face);
	previews.set(id, face);
}
export function clearPreviews() {
	for (const face of previews.values()) document.fonts.delete(face);
	previews.clear();
}
