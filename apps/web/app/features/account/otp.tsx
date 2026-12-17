import { useEffect, useRef, useState } from "react";
import "./login.css";

type Props = {
	value: string;
	onChange: (code: string) => void;
	onComplete: (code: string) => void;
	disabled?: boolean;
	invalid?: boolean;
	autoFocus?: boolean;
	label?: string;
};

const digits = (text: string) => text.normalize("NFKC").replace(/\D/g, "");

// A single native input preserves one-time-code autofill and keyboard selection.
export function OtpInput({ value, onChange, onComplete, disabled, invalid, autoFocus = true, label = "六位數驗證碼" }: Props) {
	const input = useRef<HTMLInputElement>(null);
	const [cursor, move] = useState(value.length);
	useEffect(() => {
		if (invalid && !disabled) input.current?.focus();
	}, [disabled, invalid]);
	function change(code: string) {
		if (disabled || code === value) return;
		onChange(code);
		move(code.length);
		if (code.length === 6) onComplete(code);
	}
	return (
		<div className="otpDigits">
			<input
				ref={input}
				aria-label={label}
				aria-invalid={invalid || undefined}
				aria-busy={disabled || undefined}
				autoFocus={autoFocus}
				autoComplete="one-time-code"
				inputMode="numeric"
				pattern="[0-9]{6}"
				maxLength={6}
				required
				readOnly={disabled}
				value={value}
				onChange={e => change(digits(e.currentTarget.value).slice(0, 6))}
				onPaste={e => {
					const code = digits(e.clipboardData.getData("text"));
					if (code.length < 6) return;
					e.preventDefault();
					if (code.length === 6) change(code);
				}}
				onSelect={e => move(e.currentTarget.selectionStart ?? value.length)}
				onClick={e => {
					if (disabled || !e.detail) return;
					const field = e.currentTarget;
					const { left, width } = field.getBoundingClientRect();
					const index = Math.min(value.length, Math.floor((6 * (e.clientX - left)) / width));
					field.setSelectionRange(index, index + 1);
				}}
			/>
			{Array.from({ length: 6 }, (_, i) => (
				<span key={i} aria-hidden="true" className={i === Math.min(5, cursor, value.length) ? "current" : undefined}>
					{value[i]}
				</span>
			))}
		</div>
	);
}
