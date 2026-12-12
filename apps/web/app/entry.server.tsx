import { renderToReadableStream } from "react-dom/server";
import { ServerRouter, type EntryContext } from "react-router";
export default async function handleRequest(request: Request, status: number, headers: Headers, context: EntryContext) {
	const body = await renderToReadableStream(<ServerRouter context={context} url={request.url} />, {
		onError(error) {
			status = 500;
			console.error(error);
		}
	});
	await body.allReady;
	headers.set("Content-Type", "text/html; charset=utf-8");
	return new Response(body, { status, headers });
}
