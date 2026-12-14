#!/usr/bin/env bash
set -euo pipefail

# Keep Wrangler and its child processes in a process group for cleanup.
set -m
case "${1:-prototype}" in
	production) config=wrangler.production.jsonc ;;
	prototype) config=wrangler.jsonc ;;
	*) exit 2 ;;
esac
state_dir=$(mktemp -d)
port=${EMFONT_SMOKE_PORT:-8787}
base_url="http://127.0.0.1:$port"

cleanup() {
	if [[ -n ${worker_pid:-} ]]; then
		kill -- "-$worker_pid" 2>/dev/null || true
		wait "$worker_pid" 2>/dev/null || true
	fi
	rm -rf -- "$state_dir"
}
trap cleanup EXIT

pnpm --filter @emfont/api exec wrangler d1 migrations apply DB --config "$config" --local --persist-to "$state_dir" --force
pnpm --filter @emfont/api exec wrangler dev --local --config "$config" --ip 127.0.0.1 --port "$port" --inspector-port 0 --persist-to "$state_dir" >"$state_dir/worker.log" 2>&1 &
worker_pid=$!

for ((attempt = 0; attempt < 60; attempt++)); do
	if ! kill -0 "$worker_pid" 2>/dev/null; then
		break
	fi
	if curl --fail --silent --max-time 2 "$base_url/api/ready" >/dev/null; then
		if [[ $config == wrangler.production.jsonc ]]; then
			smoke=(node scripts/verify-production.mjs "$base_url" --empty-local)
		else
			smoke=(pnpm smoke "$base_url")
		fi
		"${smoke[@]}" || {
			cat "$state_dir/worker.log" >&2
			exit 1
		}
		exit 0
	fi
	sleep 1
done

cat "$state_dir/worker.log" >&2
echo "Worker failed to become ready at $base_url" >&2
exit 1
