# 列出所有階段命令
default:
    just --list

# ================= 階段 1：本機環境 =================

# 安裝鎖檔依賴（Node 24 + pnpm 10.30.1）
install:
    pnpm install --frozen-lockfile

# 建置前端與 admin 後台（共用輸出目錄，改程式碼後重跑）
build:
    pnpm build:production

# 套用本機 D1 migrations（只動本機資料庫，不連正式站）
migrate:
    pnpm --filter @emfont/api exec wrangler d1 migrations apply emfont-production --local -c wrangler.production.jsonc

# 啟動本機 Worker，網址 http://localhost:8787
dev:
    pnpm --filter @emfont/api exec wrangler dev --local -c wrangler.production.jsonc --ip 127.0.0.1 --port 8787 --var SITE_URL:http://localhost:8787

# 一鍵環境：安裝 → 建置 → migration → 啟動
local-full: install build migrate dev

# ================= 階段 2：測試帳號（只寫本機 D1） =================

# 種入會員 m1 與管理員 a1，並各造 24 小時 session；之後用 submit / pending / approve 測投稿審核
seed-accounts:
    #!/usr/bin/env bash
    set -e
    E="pnpm --filter @emfont/api exec wrangler d1 execute emfont-production --local -c wrangler.production.jsonc --command"
    $E "INSERT OR IGNORE INTO accounts(id,email,name,role) VALUES('m1','member@local.test','測試會員','member'),('a1','admin@local.test','測試管理員','admin')"
    M=$(node -e 'console.log(require("crypto").createHash("sha256").update("member-token").digest("base64url"))')
    A=$(node -e 'console.log(require("crypto").createHash("sha256").update("admin-token").digest("base64url"))')
    $E "INSERT OR REPLACE INTO account_sessions(digest,account_id,expires_at) VALUES('$M','m1',unixepoch()+86400),('$A','a1',unixepoch()+86400)"
    echo 'Cookie：會員 __Host-emfont=member-token、管理員 __Host-emfont=admin-token'

# ================= 階段 3：投稿（會員） =================

# 上傳字檔投稿，用法：just submit path/to/font.ttf MyFont v1 [weight]
submit FONT FAMILY VERSION WEIGHT="400":
    #!/usr/bin/env bash
    set -e
    curl -sf -X POST http://localhost:8787/api/me/font-submissions \
        -H "Cookie: __Host-emfont=member-token" \
        -F family="{{FAMILY}}" -F name="{{FAMILY}}" -F weight="{{WEIGHT}}" \
        -F description=本機測試 -F licenseUrl=https://example.com/license \
        -F method=manual -F version="{{VERSION}}" -F rightsConfirmed=yes \
        -F file=@"{{FONT}}"
    echo

# ================= 階段 4：審核（管理員） =================

# 列出所有字型投稿的狀態
pending:
    curl -s http://localhost:8787/api/admin/submissions -H "Cookie: __Host-emfont=admin-token" \
        | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const f of JSON.parse(s).fonts) console.log(f.state.padEnd(18), f.family_id.padEnd(20), f.version.padEnd(12), "rev"+f.revision, f.id)})'

# 核准最新一筆待審投稿（自動排入轉檔）
approve:
    just _decide approve ""

# 退回補件，用法：just revise '請補授權證明'
revise NOTE:
    just _decide revise "{{NOTE}}"

# 拒絕，用法：just reject '授權不符'
reject NOTE:
    just _decide reject "{{NOTE}}"

# 內部用：對最新一筆待審投稿送出決定
[private]
_decide ACTION NOTE:
    #!/usr/bin/env bash
    set -e
    PICK=$(curl -sf http://localhost:8787/api/admin/submissions -H "Cookie: __Host-emfont=admin-token" \
        | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const f=JSON.parse(s).fonts.find(x=>x.state==="pending");console.log(f?f.id+" "+f.revision:"")})')
    if [ -z "$PICK" ]; then echo "沒有待審的字型投稿"; exit 1; fi
    ID=${PICK%% *}
    REV=${PICK##* }
    echo "送出 {{ACTION}}：$ID（revision $REV）"
    curl -sf -X POST "http://localhost:8787/api/admin/submissions/$ID/review" \
        -H "Cookie: __Host-emfont=admin-token" -H "Content-Type: application/json" \
        -d "{\"action\":\"{{ACTION}}\",\"revision\":$REV,\"note\":\"{{NOTE}}\"}"
    echo

# ================= 階段 5：轉檔 Runner（需 Docker） =================

# 下載示範用原始字檔到 /tmp/demo-fonts（目錄不能已存在）
download-demo-font:
    pnpm exec node scripts/pilot/fetch-sources.mjs /tmp/demo-fonts

# 產生 apps/api/.dev.vars 的本機 RUNNER_TOKEN（已存在則不動）
dev-vars:
    @if [ -f apps/api/.dev.vars ]; then echo "apps/api/.dev.vars 已存在"; else printf 'RUNNER_TOKEN=%s\n' "$(node -e 'console.log(require("crypto").randomBytes(24).toString("base64url"))')" > apps/api/.dev.vars; echo "已寫入 apps/api/.dev.vars，重啟 just dev 生效"; fi

# 建置轉檔容器映像
staticfont-runner-build:
    docker build -t emfont-runner:local apps/runner

# 直接用轉檔容器靜態切包，不經過 Worker（無 32 MiB 上傳限制），用法：just convert path/to/font.ttf MyFont [weight]
convert FONT FAMILY WEIGHT="400":
    #!/usr/bin/env bash
    set -e
    out=$(mktemp -d "$HOME/emfont-convert.XXXXXX")
    docker run --rm --read-only --network none --user "$(id -u):$(id -g)" \
        --memory 2g --cpus 2 \
        -v "{{FONT}}:/sources/font.ttf:ro" \
        -v "$PWD/packages/font-packs/generated:/plans:ro" \
        -v "$out:/output" emfont-runner:local \
        /sources/font.ttf /plans/zh-Hant.bin "{{FAMILY}}" "{{WEIGHT}}" /output
    echo "產物在 $out，看 manifest.json 的涵蓋範圍與各包 SHA-256"

# 啟動本機 Runner，領取佇列中的工作並轉檔
runner:
    # 工作目錄必須在 $HOME 內：macOS coilma 對 /var/folders 的掛載只有 root 可寫，非 root 的轉檔容器會 Permission denied。
    # token 與 apps/api/.dev.vars 同步；正式環境用 /opt/emfont-production/runner.env，和 recipe 無關。
    mkdir -p "$HOME/emfont-runner-tmp"
    EMFONT_URL=http://127.0.0.1:8787 STATE_DIRECTORY="$HOME/emfont-runner-tmp" RUNNER_TOKEN="$(sed -n 's/^RUNNER_TOKEN=//p' apps/api/.dev.vars)" python3 apps/runner-service/runner.py

# 匯入兩套 pilot 字型（計畫匯入路線，非投稿審核路線）
job:
    EMFONT_URL=http://127.0.0.1:8787 RUNNER_TOKEN="$(sed -n 's/^RUNNER_TOKEN=//p' apps/api/.dev.vars)" node apps/runner-service/import.mjs GenYoGothicTW v2.100 400 ~/emfont-pilot-fonts/GenYoGothicTW.otf packages/font-packs/generated/zh-Hant.bin
    EMFONT_URL=http://127.0.0.1:8787 RUNNER_TOKEN="$(sed -n 's/^RUNNER_TOKEN=//p' apps/api/.dev.vars)" node apps/runner-service/import.mjs ChenYuLuoYan v2.0 100 ~/emfont-pilot-fonts/ChenYuLuoYan.ttf packages/font-packs/generated/zh-Hant.bin

# ================= 階段 6：自動化測試 =================

# 跑所有套件的單元測試（API 帳號、投稿、GitHub 同步、SDK 等）
test:
    pnpm test

# 對本機站逐頁 smoke 測試（須先另開終端跑 just dev）
smoke:
    pnpm smoke
