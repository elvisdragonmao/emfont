import Missing from "./features/not-found";
export function loader() {
	throw new Response("Not found", { status: 404 });
}
export default Missing;
export function ErrorBoundary() {
	return <Missing />;
}
