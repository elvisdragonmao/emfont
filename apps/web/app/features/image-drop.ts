import { useEffect, useEffectEvent, useState, type RefObject } from "react";

// Keep native text dragging intact. File drops outside a restricted zone must not navigate away.
export function useImageDrop(upload: (file: File) => void, reject: (message: string) => void, disabled: boolean, zone?: RefObject<HTMLElement | null>) {
	const [active, setActive] = useState(false);
	const receive = useEffectEvent((files: FileList) => {
		if (files.length !== 1) return reject("一次請拖入一張圖片。");
		upload(files[0]);
	});
	useEffect(() => {
		let depth = 0;
		const inside = (event: DragEvent) => !disabled && (!zone || (event.target instanceof Node && !!zone.current?.contains(event.target)));
		function over(event: DragEvent) {
			if (!event.dataTransfer?.types.includes("Files")) return;
			event.preventDefault();
			if (event.type === "dragenter") depth++;
			const valid = inside(event);
			event.dataTransfer.dropEffect = valid ? "copy" : "none";
			setActive(valid);
		}
		function reset() {
			depth = 0;
			setActive(false);
		}
		function leave(event: DragEvent) {
			if (!depth) return;
			if (--depth === 0 || (!event.relatedTarget && (event.clientX <= 0 || event.clientY <= 0 || event.clientX >= window.innerWidth || event.clientY >= window.innerHeight))) reset();
		}
		function drop(event: DragEvent) {
			reset();
			if (!event.dataTransfer?.files.length) return;
			event.preventDefault();
			if (inside(event)) receive(event.dataTransfer.files);
		}
		window.addEventListener("dragenter", over);
		window.addEventListener("dragover", over);
		window.addEventListener("dragleave", leave);
		window.addEventListener("dragend", reset);
		window.addEventListener("blur", reset);
		window.addEventListener("drop", drop);
		return () => {
			window.removeEventListener("dragenter", over);
			window.removeEventListener("dragover", over);
			window.removeEventListener("dragleave", leave);
			window.removeEventListener("dragend", reset);
			window.removeEventListener("blur", reset);
			window.removeEventListener("drop", drop);
		};
	}, [zone, disabled]);
	return active && !disabled;
}
