import { Star } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { siGithub } from "simple-icons";

const repository = "elvisdragonmao/emfont";
export const projectUrl = "https://github.com/" + repository;

export function GithubStars() {
	const link = useRef<HTMLAnchorElement>(null);
	const [nearby, setNearby] = useState(false);
	useEffect(() => {
		const observer = new IntersectionObserver(([entry]) => setNearby(entry.isIntersecting), { rootMargin: "500px" });
		observer.observe(link.current!);
		return () => observer.disconnect();
	}, []);
	const { data: stars, isError } = useQuery({
		queryKey: ["github-stars", repository],
		enabled: nearby,
		staleTime: 600_000,
		refetchInterval: 600_000,
		queryFn: async ({ signal }) => {
			const response = await fetch("https://api.github.com/repos/" + repository, { signal, referrerPolicy: "no-referrer" });
			if (!response.ok) throw new Error("GitHub " + response.status);
			const { stargazers_count }: { stargazers_count: number } = await response.json();
			if (!Number.isSafeInteger(stargazers_count)) throw new Error("Missing GitHub star count");
			return stargazers_count;
		}
	});
	return (
		<a ref={link} className="pill githubStars" href={projectUrl} target="_blank" rel="noopener noreferrer">
			<GithubIcon size={17} />
			Star on GitHub
			{(stars !== undefined || !isError) && (
				<span>
					<Star weight="fill" aria-hidden="true" />
					{stars?.toLocaleString("en-US") ?? "…"}
				</span>
			)}
		</a>
	);
}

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
