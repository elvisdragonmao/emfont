emfont:
  echo 'This is emfont dev recipe.'
local-full:
    echo 'start local full build'
    pnpm install --frozen-lockfile
    pnpm build:production
    pnpm --filter @emfont/api exec wrangler d1 migrations apply emfont-production --local -c wrangler.production.jsonc
    pnpm --filter @emfont/api exec wrangler dev --local -c wrangler.production.jsonc --ip 127.0.0.1 --port 8787 --var SITE_URL:http://localhost:8787
download-demo-font:
    pnpm exec node scripts/pilot/fetch-sources.mjs /tmp/demo-fonts
    # argv[1] is the path to the directory. It should not exist before running this command.
staticfont-runner-build:
    docker build -t emfont-runner:local apps/runner
runner:
    # 工作目錄必須在 $HOME 內：macOS coilma 對 /var/folders 的掛載只有 root 可寫，非 root 的轉檔容器會 Permission denied。
    # token 與 apps/api/.dev.vars 同步；正式環境用 /opt/emfont-production/runner.env，和 recipe 無關。
    mkdir -p "$HOME/emfont-runner-tmp"
    EMFONT_URL=http://127.0.0.1:8787 STATE_DIRECTORY="$HOME/emfont-runner-tmp" RUNNER_TOKEN="$(sed -n 's/^RUNNER_TOKEN=//p' apps/api/.dev.vars)" python3 apps/runner-service/runner.py
job:
    EMFONT_URL=http://127.0.0.1:8787 RUNNER_TOKEN="$(sed -n 's/^RUNNER_TOKEN=//p' apps/api/.dev.vars)" node apps/runner-service/import.mjs GenYoGothicTW v2.100 400 ~/emfont-pilot-fonts/GenYoGothicTW.otf packages/font-packs/generated/zh-Hant.bin
    EMFONT_URL=http://127.0.0.1:8787 RUNNER_TOKEN="$(sed -n 's/^RUNNER_TOKEN=//p' apps/api/.dev.vars)" node apps/runner-service/import.mjs ChenYuLuoYan v2.0 100 ~/emfont-pilot-fonts/ChenYuLuoYan.ttf packages/font-packs/generated/zh-Hant.bin