import { family, fonts } from "@emfont/catalog";
import { Dropdown } from "@emfont/ui";

type Props = { value: string; change: (id: string) => void; label: string; placeholder?: string; omit?: string[]; empty?: string };
export function SelectFont({ value, change, label, placeholder, omit = [], empty }: Props) {
	const options = fonts.filter(f => !omit.includes(f.id)).map(f => ({ value: f.id, label: f.name, detail: f.author, keywords: f.id + " " + f.kind, fontFamily: family(f) }));
	return <Dropdown searchable label={label} placeholder={placeholder} value={value} onChange={change} options={empty ? [{ value: "", label: empty }, ...options] : options} />;
}
