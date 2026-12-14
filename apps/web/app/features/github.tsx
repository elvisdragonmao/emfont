import { siGithub } from "simple-icons";
export function GithubIcon({ size = 21 }: { size?: number }) {
	return (
		<svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
			<path d={siGithub.path} />
		</svg>
	);
}
export function GithubLink({ href }: { href: string }) {
	return (
		<a href={href} className="githubLink" aria-label="GitHub 專案" title="GitHub">
			<GithubIcon />
		</a>
	);
}
