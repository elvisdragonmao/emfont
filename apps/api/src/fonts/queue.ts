import { HTTPException } from "hono/http-exception";
import type { Bindings } from "../bindings";
import { digest, familyID, requireValid, sha256, validateSource, versionID } from "./validation";

type Input = { family: string; version: string; weight: number; source: ArrayBuffer; planHash: string; name?: string };
type Approval = { statement: D1PreparedStatement; submissionId: string };

export async function queueFont(env: Bindings, input: Input, approval?: Approval) {
	const { family, version, weight, source, planHash, name } = input;
	requireValid(familyID.test(family) && versionID.test(version) && digest.test(planHash) && Number.isInteger(weight) && weight >= 1 && weight <= 1000, "Invalid job parameters");
	const ext = validateSource(source);
	if (!(await env.FILES.head(`plans/${planHash}/plan.bin`))) throw new HTTPException(409, { message: "Missing font plan" });
	const sourceKey = `sources/${await sha256(source)}.${ext}`;
	await env.FILES.put(sourceKey, source, { onlyIf: { etagDoesNotMatch: "*" } });
	const id = approval?.submissionId ?? crypto.randomUUID();
	const guard = approval ? " WHERE EXISTS (SELECT 1 FROM font_submissions WHERE id=? AND state='approved' AND job_id=?)" : " WHERE 1";
	const values = approval ? [id, id] : [];
	const results = await env.DB.batch([
		...(approval ? [approval.statement] : []),
		env.DB.prepare(`INSERT INTO families(id,name) SELECT ?,?${guard} ON CONFLICT(id) DO NOTHING`).bind(family, name ?? family, ...values),
		env.DB.prepare(
			`INSERT INTO conversion_jobs(id,family,version,sourceKey,planHash,weight,createdAt)
		SELECT ?,?,?,?,?,?,unixepoch()${guard} ${approval ? "ON CONFLICT(id)" : "ON CONFLICT(family,version)"} DO NOTHING`
		).bind(id, family, version, sourceKey, planHash, weight, ...values),
		env.DB.prepare("SELECT id,state FROM conversion_jobs WHERE family=? AND version=? AND sourceKey=? AND planHash=? AND weight=?").bind(family, version, sourceKey, planHash, weight)
	]);
	const job = results.at(-1)?.results[0] as { id: string; state: string } | undefined;
	if (!job || (approval && job.id !== id)) throw new HTTPException(409, { message: "Version or approval conflict" });
	return job;
}
