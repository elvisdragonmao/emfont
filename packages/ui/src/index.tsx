import { ArrowUpRight, Check, Copy, UploadSimple, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, type LinkProps } from "react-router";
export function Go(props: LinkProps) {
	const { pathname } = useLocation();
	const to = typeof props.to === "string" ? props.to : props.to.pathname;
	const withinDocs = pathname.startsWith("/docs") && to?.startsWith("/docs");
	const same = to?.split(/[?#]/)[0] === pathname;
	return <Link viewTransition={!withinDocs && !same} prefetch="intent" {...props} />;
}
export function Head({ title, children, sub }: { title: string; children?: ReactNode; sub?: string }) {
	return (
		<div className="heading">
			<div>
				{sub && <div className="kicker">{sub}</div>}
				<h1>{title}</h1>
			</div>
			{children}
		</div>
	);
}
export function Row({ to, title, meta, children }: { to: string; title: string; meta?: string; children?: ReactNode }) {
	return (
		<Go to={to} className="row">
			{children}
			<strong>{title}</strong>
			<small>{meta}</small>
			<ArrowUpRight size={22} />
		</Go>
	);
}
export function CopyButton({ value, label = "複製" }: { value: string; label?: string }) {
	const [status, set] = useState("");
	useEffect(() => {
		if (status) {
			const timer = setTimeout(() => set(""), 2200);
			return () => clearTimeout(timer);
		}
	}, [status]);
	return (
		<button
			className="pill"
			onClick={async () => {
				try {
					await navigator.clipboard.writeText(value);
					set("已複製");
				} catch {
					window.prompt("請手動複製", value);
				}
			}}
		>
			{status ? <Check /> : <Copy />}
			{status || label}
		</button>
	);
}
export function Dialog({ children, close, label, hideLabel }: { hideLabel?: boolean; children: ReactNode; close: () => void; label: string }) {
	const ref = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const el = ref.current!;
		el.showModal();
		el.querySelector("input")?.focus();
		return () => el.close();
	}, []);
	return (
		<dialog
			ref={ref}
			onCancel={e => {
				e.preventDefault();
				close();
			}}
			aria-label={label}
			onClick={e => {
				if (e.target === ref.current) close();
			}}
		>
			<div className="sheet">
				<div className={hideLabel ? "sheetClose" : "spread"}>
					{!hideLabel && <strong>{label}</strong>}
					<button aria-label="關閉" onClick={close}>
						<X size={24} />
					</button>
				</div>
				{children}
			</div>
		</dialog>
	);
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
	return (
		<label className="formField">
			<span>{label}</span>
			{children}
		</label>
	);
}

export function FileButton({ label, accept, onFile, disabled }: { label: string; accept: string; onFile: (file: File) => void; disabled?: boolean }) {
	return (
		<label className="pill fileButton">
			<UploadSimple aria-hidden="true" />
			{label}
			<input
				type="file"
				accept={accept}
				disabled={disabled}
				onChange={e => {
					const file = e.currentTarget.files?.[0];
					e.currentTarget.value = "";
					if (file) onFile(file);
				}}
			/>
		</label>
	);
}
export { Dropdown } from "./dropdown";
