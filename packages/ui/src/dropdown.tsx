import { CaretDown, Check, MagnifyingGlass } from "@phosphor-icons/react";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

type Option = { value: string; label: string; detail?: string; keywords?: string; fontFamily?: string };
type Props = {
	label: string;
	value: string;
	options: readonly (Option | string)[];
	onChange: (value: string) => void;
	placeholder?: string;
	searchable?: boolean;
	disabled?: boolean;
};

export function Dropdown({ label, value, options, onChange, placeholder = label, searchable, disabled }: Props) {
	const id = useId();
	const trigger = useRef<HTMLSpanElement>(null),
		menu = useRef<HTMLSpanElement>(null);
	const [open, show] = useState(false),
		[query, search] = useState(""),
		[cursor, move] = useState(0);
	const choices = options.map(o => (typeof o === "string" ? { label: o, value: o } : o));
	const selected = choices.find(o => o.value === value);
	const needle = query.trim().toLowerCase();
	const items = needle ? choices.filter(o => [o.label, o.keywords, o.detail].join(" ").toLowerCase().includes(needle)) : choices;
	const index = Math.min(cursor, items.length - 1);
	function start() {
		if (open) return;
		move(
			Math.max(
				0,
				choices.findIndex(o => o.value === value)
			)
		);
		show(true);
	}
	function close() {
		show(false);
		search("");
	}
	function choose(option: Option) {
		close();
		onChange(option.value);
	}
	function keyDown(e: KeyboardEvent) {
		if (e.nativeEvent.isComposing) return;
		if (e.key === "Escape" && open) {
			e.preventDefault();
			e.stopPropagation();
			close();
		} else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			if (!open) start();
			else move(Math.max(0, Math.min(items.length - 1, index + (e.key === "ArrowDown" ? 1 : -1))));
		} else if (open && (e.key === "Enter" || (!searchable && e.key === " "))) {
			e.preventDefault();
			if (items[index]) choose(items[index]);
		} else if (open && !searchable && (e.key === "Home" || e.key === "End")) {
			e.preventDefault();
			move(e.key === "Home" ? 0 : items.length - 1);
		}
	}
	// The top layer keeps menus visible inside scrollable tables and modal drawers.
	useLayoutEffect(() => {
		if (!open) return;
		const list = menu.current!,
			anchor = trigger.current!;
		list.showPopover();
		function place() {
			const r = anchor.getBoundingClientRect(),
				gap = 6,
				margin = 10;
			const viewport = window.visualViewport;
			const top = viewport?.offsetTop ?? 0,
				height = viewport?.height ?? innerHeight;
			const below = height + top - r.bottom - gap - margin,
				above = r.top - top - gap - margin;
			const up = below < Math.min(300, list.scrollHeight) && above > below;
			const width = Math.min(innerWidth - margin * 2, Math.max(r.width, searchable ? 280 : 146));
			Object.assign(list.style, {
				width: width + "px",
				left: Math.max(margin, Math.min(r.left, innerWidth - width - margin)) + "px",
				maxHeight: Math.max(0, Math.min(300, up ? above : below)) + "px",
				top: up ? "auto" : r.bottom + gap + "px",
				bottom: up ? innerHeight - r.top + gap + "px" : "auto"
			});
		}
		function outside(e: Event) {
			if (!anchor.contains(e.target as Node)) close();
		}
		place();
		window.addEventListener("resize", place);
		window.addEventListener("scroll", place, true);
		window.visualViewport?.addEventListener("resize", place);
		document.addEventListener("pointerdown", outside);
		return () => {
			list.hidePopover();
			window.removeEventListener("resize", place);
			window.removeEventListener("scroll", place, true);
			window.visualViewport?.removeEventListener("resize", place);
			document.removeEventListener("pointerdown", outside);
		};
	}, [open, searchable]);
	useLayoutEffect(() => {
		if (!open) return;
		const list = menu.current!,
			row = list.children[index] as HTMLElement | undefined;
		if (!row) return;
		if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
		else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
	}, [index, open, query]);
	const props = {
		role: "combobox",
		"aria-label": label,
		"aria-expanded": open,
		"aria-controls": open ? id : undefined,
		"aria-activedescendant": open && index >= 0 ? id + index : undefined,
		disabled,
		onKeyDown: keyDown,
		onBlur: close
	};
	return (
		<span className="dropdown" ref={trigger}>
			{searchable ? (
				<>
					<MagnifyingGlass className="dropdownSearch" size={17} />
					<input
						{...props}
						className="dropdownTrigger"
						autoComplete="off"
						aria-autocomplete="list"
						value={open ? query : (selected?.label ?? "")}
						placeholder={open && !label.startsWith("搜尋") ? "搜尋" + label : placeholder}
						onClick={start}
						onFocus={start}
						onChange={e => {
							search(e.target.value);
							move(0);
							show(true);
						}}
					/>
				</>
			) : (
				<button
					{...props}
					type="button"
					className="dropdownTrigger"
					onClick={e => {
						e.currentTarget.focus({ preventScroll: true });
						if (open) close();
						else start();
					}}
				>
					<span>{selected?.label ?? placeholder}</span>
					<CaretDown size={14} />
				</button>
			)}
			{open && (
				<span ref={menu} popover="manual" className="dropdownMenu" id={id} role="listbox" aria-label={label} onMouseDown={e => e.preventDefault()}>
					{items.map((o, i) => (
						<span
							role="option"
							aria-selected={o.value === value}
							data-active={index === i}
							key={o.value}
							id={id + i}
							onMouseMove={() => move(i)}
							onClick={e => {
								e.preventDefault();
								choose(o);
							}}
						>
							<span style={{ fontFamily: o.fontFamily }}>{o.label}</span>
							{o.detail && <small>{o.detail}</small>}
							{o.value === value && <Check weight="bold" size={16} />}
						</span>
					))}
					{!items.length && <small role="status">找不到符合的項目</small>}
				</span>
			)}
		</span>
	);
}
