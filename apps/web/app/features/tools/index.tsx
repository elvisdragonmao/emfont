import { Head, Row } from "@emfont/ui";
import { useParams } from "react-router";
import "../fonts/type.css";
import { tools } from "../guide/content";
import Missing from "../not-found";
import { Analyze } from "./analyze";
import { Compare } from "./compare";
import "./tools.css";
export function loader({ params }: { params: { tool?: string } }) {
	if (params.tool && !tools.some(([key]) => key === params.tool)) throw new Response(null, { status: 404 });
	return null;
}
export function ErrorBoundary() {
	return <Missing />;
}
export default function Tools() {
	const { tool } = useParams(),
		info = tools.find(a => a[0] === tool);
	return (
		<>
			<Head title={info?.[1] || "字型工具"} />
			{!info ? (
				tools.map(([slug, title, note], i) => (
					<Row key={slug} to={"/tools/" + slug} title={title} meta={note}>
						<small>0{i + 1}</small>
					</Row>
				))
			) : tool === "compare" ? (
				<Compare />
			) : (
				<Analyze />
			)}
		</>
	);
}
