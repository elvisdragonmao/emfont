import { Check, Copy } from "@phosphor-icons/react";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdown from "highlight.js/lib/languages/markdown";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import { useEffect, useMemo, useState } from "react";
import "./code-block.css";

const syntax = hljs.newInstance();
for (const [name, grammar] of Object.entries({ bash, css, javascript, json, markdown, typescript, xml })) syntax.registerLanguage(name, grammar);

export function CodeCopy({ code, label }: { code: string; label: string }) {
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 1800);
		return () => clearTimeout(timer);
	}, [copied]);
	async function copy() {
		try {
			await navigator.clipboard.writeText(code);
			setCopied(true);
		} catch {
			window.prompt("請手動複製", code);
		}
	}
	return (
		<button className="codeCopy" type="button" aria-label={copied ? "已複製" : label} title={copied ? "已複製" : label} onClick={copy}>
			{copied ? <Check aria-hidden size={18} weight="bold" /> : <Copy aria-hidden size={18} />}
			<span className="sr-only" role="status">
				{copied ? "已複製" : ""}
			</span>
		</button>
	);
}

export function CodeBlock({ code, language }: { code: string; language: string }) {
	const html = useMemo(() => (syntax.getLanguage(language) ? syntax.highlight(code, { language }).value : null), [code, language]);
	return (
		<div className="codeBlock">
			<pre tabIndex={0}>{html === null ? <code>{code}</code> : <code dangerouslySetInnerHTML={{ __html: html }} />}</pre>
			<CodeCopy key={code} code={code} label={"複製 " + (language === "markdown" ? "Markdown" : language.toUpperCase())} />
		</div>
	);
}
