# Deploy a-search (installable playbook)

Operator playbook to bring up **ASearchStack** on AWS for the already-enabled
registry sources (amazon, ebay, rakuten, cj, awin, impact). **Never put secret
values in this file, in git, or in synth snapshots.**

Cross-links: [cdk/README.md](../cdk/README.md) - [environments.md](environments.md) -
[rclone-results.md](rclone-results.md) - [release-installable.md](release-installable.md) -
[secrets-matrix.md](secrets-matrix.md) (when present; FR-138/FR-150).

## 1. Prerequisites

| Need | Notes |
|------|--------|
| Node >= 20 | `package.json` engines |
| Repo checkout | `npm ci` or `npm install` at repo root |
| AWS CLI / CDK credentials | Account + region for deploy (SSO, env keys, or instance role) |
| `npm run synth` exit 0 | Local gate before deploy |
| Secrets Manager secrets | JWT, MSSQL, per-provider JSON - create in AWS first (placeholders only in git) |

```bash
npm ci
npm run synth
```

## 2. AWS auth

Confirm the caller can deploy CloudFormation in the target account/region:

```bash
aws sts get-caller-identity
aws configure get region
# or: export AWS_PROFILE=... AWS_REGION=eu-west-2
```

Do not paste access keys into docs, tickets, or chat.

## 3. CDK bootstrap (once per account/region)

```bash
npx cdk bootstrap aws://ACCOUNT_ID/REGION --app "node cdk/bin/a-search.js"
```

Skip if the account/region is already bootstrapped for CDK v2.

## 4. Fill secrets (ops - values stay in AWS)

Create or reuse Secrets Manager secrets. JSON **key names** only below - never
real passwords, tokens, or JWTs in git.

### Entry JWT (FR-136 / FR-123)

Prefer an existing secret complete ARN:

```bash
npx cdk deploy --app "node cdk/bin/a-search.js" ASearchStack \
  -c jwtSecretArn=arn:aws:secretsmanager:REGION:ACCOUNT:secret:name-XXXXXX
```

Secret JSON string fields:

| Key | Notes |
|-----|--------|
| `JWT_ISSUER` | Required at runtime |
| `JWT_AUDIENCE` | Required at runtime |
| `JWT_JWKS_URL` | Prefer for production (asymmetric) |
| `JWT_SECRET` | HS256 lab/fixtures; optional if JWKS set |
| `JWT_HS256_SECRET` | Optional alias - entry also accepts this name |

When `jwtSecretArn` is omitted, the stack creates `EntryJwtSecret` with
`GenerateSecretString` / `secretStringTemplate` JSON placeholders for
`JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_JWKS_URL`, plus a generated `JWT_SECRET`
(FR-3945). Output `EntryJwtSecretArn` prints the ARN. Replace the placeholder
values with real issuer/JWKS/secret before serving traffic (dynamic refs resolve
at deploy time so a fresh stack no longer rolls back on EntryFunction).
Secret uses RemovalPolicy RETAIN.

Entry receives `secretsmanager:GetSecretValue` on that secret only (`grantRead`) -
never `Resource *` for secrets.

Detail: [endpoint-search.md](endpoint-search.md) **JWT deploy config (FR-123)**.

### MSSQL (FR-137) --- omit for new stack (FR-3948)

**New stack (FR-3948 / FR-122 LOCKED C):** do **not** pass `-c mssqlSecretArn`
(or `-c mssqlAppSecretArn`). AWS Lambdas do not connect to MSSQL; DB-backed
work runs on **walrus**. Live DB name is **`a_search`** (FR-251), never
`madeiradb` for writers. See [environments.md](environments.md).

**Legacy only** (old stacks / pins; not the new-stack install path):

```bash
  -c mssqlSecretArn=arn:aws:secretsmanager:REGION:ACCOUNT:secret:name-XXXXXX \
  -c mssqlSandboxDatabase=YOUR_SANDBOX_DB
```

Secret JSON keys: `SERVER`, `USER`, `PASSWORD`. `MSSQL_DATABASE` is plain CDK
context (live default **`a_search`**, FR-251). Legacy targets were maintainer,
local workers, awin/impact onboarding - not live marketplace workers.

### Provider credentials (FR-138 / FR #4336 / FR #4650)

`npm run deploy` first runs `cdk/lib/fill-madeira-ssm-env.js`, which fills
`providers/live/<id>/.env` from kebab-case `/madeira/<id>/*` SSM **only for
providers enabled** in `providers/registry.json` (live or sandbox). Today that
is amazon, ebay, and etsy when those ids are enabled (e.g. `access-key`,
`associate-tag`, `client-id`, `api-key`; values are never printed). A registry
row with both envs false is skipped. **Missing `/madeira/*` is never an
error** --- that provider stays off (no `.env` written) and appears in one
deploy warning that lists disabled providers and missing path/key names only.

Each enabled live provider's `.env` is then bundled into that worker Lambda.
The file stays gitignored in git, but the worker asset pack uses
`IgnoreMode.DOCKER` so CDK does not strip `.env` via the repo `.gitignore`
(FR #4560). When an enabled provider `.env` is missing required key *names*,
synth keeps Lambda, queue, and DLQ (no delete) but **does not fan out** from
`/search` to that provider (provider off). One warning lists every disabled
provider and why (key names only; never values).

**Kelkoo** has no `/madeira/kelkoo/*` SSM path and no Secrets Manager secret.
Ops supply `providers/live/kelkoo/.env` (gitignored) from the Kelkoo Publisher
Center Shopping API JWT (`KELKOO_API_KEY`) plus `KELKOO_PUBLISHER_ID` when
search should run. Without that file, Kelkoo resources stay (DLQ kept) but
`/search` does not fan out to Kelkoo (FR #4650). Rakuten and CJ use their
bundled `.env` files the same way (operator secret files on the deploy host).

Do not pass amazonProviderSecretArn or any other ProviderSecretArn. Live search
workers are amazon, ebay, rakuten, cj, kelkoo, skimlinks, and etsy. AliExpress
and Bol stay in the registry turned off. See [secrets-matrix.md](secrets-matrix.md).

Etsy (FR #4510): when Etsy is enabled, put the Open API v3 keystring in SSM
before deploy:

```bash
aws ssm put-parameter --name /madeira/etsy/api-key --type SecureString --value 'KEYSTRING' --region eu-west-2
# optional when the key is not already keystring:shared_secret
# aws ssm put-parameter --name /madeira/etsy/shared-secret --type SecureString --value 'SECRET' --region eu-west-2
```

## 5. cdk deploy (+ IAM smoke, FR #4881)

Prefer the FR-141 wrapper (requires account context; never commit account IDs):

```bash
npm run deploy -- -c account=ACCOUNT_ID -c region=eu-west-2
```

`npm run deploy` runs fill-madeira SSM + `stage-entry`, then
`scripts/cdk-deploy-with-smoke.js` which:

1. runs `npx --no-install cdk deploy ...` with `-c requireDeployEnv=true`
2. on cdk exit 0, runs `node scripts/smoke-deploy.js --stack <same>` (IAM SigV4
   against stack output **SearchApiUrl**; optional `--region` / `-c region=`
   is forwarded). A non-200 fails the whole deploy step.

No hand-set `A_SEARCH_API_URL` or JWT is required for this path (FR #4888).
`npm run deploy` sets `-c requireDeployEnv=true` so a missing account exits with
`FR-141: missing deploy account...`. Aliases: `deployAccount` / `deployRegion`.
Fallback env: `CDK_DEFAULT_ACCOUNT` / `CDK_DEFAULT_REGION`. Stack default: `ASearchStack`
(or `A_SEARCH_STACK`).

Or call CDK directly from repo root (skips the automatic smoke --- then run
section 7 manually). Provider secret ARNs are optional and must be real; omit
them on a first deploy:

```bash
npx cdk deploy --app "node cdk/bin/a-search.js" ASearchStack \
  -c jwtSecretArn=arn:aws:secretsmanager:... \
  # legacy only (omit for new stack / FR-3948): -c mssqlSecretArn=arn:aws:secretsmanager:... \
  # legacy only: -c mssqlSandboxDatabase=YOUR_SANDBOX_DB \
  -c rakutenProviderSecretArn=arn:... \
  -c cjProviderSecretArn=arn:... \
  -c awinProviderSecretArn=arn:... \
  -c impactProviderSecretArn=arn:...
```

Approve IAM/security-group changes when the CLI prompts. Stay-dark Phase-2
providers remain disabled in the registry - this playbook does not enable them.

### CORS allowlist (FR-153)

HttpApi CORS covers `/search`, `/selftest`, and `/account/performance`. Pass an
explicit origin allowlist (comma-separated). Synth default is localhost-only;
empty `-c corsOrigins=` means deny (no origins). **Never** use public wildcard
`*` (rejected at synth).

```bash
  -c corsOrigins=https://club.example,https://www.club.example
```

Browser callers (Club Madeira) need their site origin(s) listed. JWT stays in
the `Authorization` header (allowed by the CORS preflight).

### Cost tags (FR-155)

All taggable stack resources get cost allocation tags:

| Tag | Value |
|-----|--------|
| `Project` | `a-search` (fixed) |
| `Env` | from `-c stage=` (preferred), else `-c env=` / `-c costEnv=`; default `default` when unset |

```bash
  -c stage=prod
```

Use the same `stage` key as FR-156 name suffixes. AWS Organizations tag
policies are out of scope.

### Parallel stage install (FR-156)

Optional `-c stage=` suffixes physical names (functions, queues, DLQs, alarms,
rules, API name, SNS topic) and the CloudFormation stack id so a second install
can sit beside production:

| Context | Stack id | Example function |
|---------|----------|------------------|
| (unset / empty) | `ASearchStack` | `a-search-entry` |
| `-c stage=dev` | `ASearchStack-dev` | `a-search-entry-dev` |

```bash
npm run deploy -- -c account=ACCOUNT_ID -c region=eu-west-2 -c stage=dev
```

ResultsBucket stays CDK auto-named (unique per stack). Multi-region strategy is LOCKED active-passive (see [multi-region.md](multi-region.md) FR-190). Multi-region active-active
is out of scope. Same `stage` key feeds FR-155 cost `Env` tags.

### API access logs + throttle (FR-157)

HTTP API `$default` stage writes access logs to a dedicated CloudWatch LogGroup
(30-day retention) and applies conservative default-route throttling so burst
abuse does not melt worker queues. Override via context:

| Context | Default | Meaning |
|---------|---------|---------|
| `apiThrottleRate` | `20` | Steady-state requests/sec |
| `apiThrottleBurst` | `40` | Short burst ceiling |

```bash
  -c apiThrottleRate=50 -c apiThrottleBurst=100
```

WAF WebACL is out of scope for this FR.

## 6. Read stack outputs

After deploy succeeds, note at least:

| Output | Use |
|--------|-----|
| **SearchApiUrl** | HTTP API base - `POST {url}/search` (JWT legacy + FR #4030 agent fan-out), `GET\|POST {url}/selftest`. Agent `/search` docs: [search-fanout.md](./search-fanout.md). |
| **Walrus SQL drain IAM** | Walrus drains `a-search-db-backed` via `Register-WalrusSqlDrainService.ps1` (see [walrus-sql-drain.md](./walrus-sql-drain.md) and [search-fanout.md](./search-fanout.md)). Pass `-SqsDbBackedUrl` from the stack queue output. CDK may still emit legacy `RedqueenSqlDrainUserName` / `a-search-redqueen-sql-drain` from #4030 - mint keys for the walrus drain host, not redqueen. |
| `ResultsBucketName` | Pass to rclone / `S3_RESULTS_BUCKET` |
| `EntryJwtSecretArn` / `MssqlSecretArn` / `*ProviderSecretArn` | Confirm secret wiring |

```bash
# Example: print SearchApiUrl from CloudFormation stack outputs
aws cloudformation describe-stacks --stack-name ASearchStack \
  --query "Stacks[0].Outputs[?OutputKey=='SearchApiUrl'].OutputValue" \
  --output text
```

## 7. Smoke (FR-144 / FR #4888 / FR #4881)

`/search` and `/selftest` use API Gateway **IAM** (SigV4 `execute-api`). The
smoke host default AWS credential chain signs the request. No JWT.

**Automatic:** `npm run deploy` already runs this smoke after a successful
`cdk deploy` (FR #4881) using stack output **SearchApiUrl** --- no hand-set
`A_SEARCH_API_URL` needed for that path.

**Manual re-smoke** (same SigV4 path; keep `npm run smoke-deploy` for ops):

```bash
# URL from stack output SearchApiUrl (default stack ASearchStack)
npm run smoke-deploy
# or override:
node scripts/smoke-deploy.js --stack ASearchStack --region eu-west-2
node scripts/smoke-deploy.js --url "$A_SEARCH_API_URL"
```

The script asserts:

1. `POST {SearchApiUrl}/search` with `Authorization: AWS4-HMAC-SHA256 ...` -> **HTTP 200** + `accepted: true` + `searchId`
2. `GET {SearchApiUrl}/selftest?sandbox=true` (same SigV4) -> **HTTP 200** + selftest JSON shape (`ok`, `providers[].id`/`ok`) per [endpoint-selftest.md](endpoint-selftest.md). Provider probe failures are reported in the table and are **not** fatal (no live provider credentials required for the accept/shape path).

Optional manual follow-up: confirm a results object appears under `{env}/{source}/...` in S3 (and on the rclone mount after step 8).

**Intake egress smoke (FR-158):** from the same account/region, measure
`POST https://irc.ntsa.uk/bob/v1/intake` (or `A_SEARCH_INTAKE_URL` if set) returns
success; if blocked, expect CloudWatch `intake_egress_blocked` on the next fatal
path - see [intake-on-exception.md](intake-on-exception.md) and section FR-158 below.

**Caller impact (FR #4888 / #5086):** API Gateway requires SigV4 on `/search` and
`/selftest`. Unsigned requests stop at the gateway (403). Entry `/search` agent
fan-out does **not** require `x-agent-api-key` (IAM only). Legacy JWT body shape
on `/search` still accepts IAM identity first, then JWT. Cloud shop IAM users
`a-search-redqueen-annotator` and `a-search-redqueen-agents` are granted
`execute-api:Invoke` on `/search` and `/selftest` in CDK (FR #5358).
`redqueen/src/guidSearch.js` and club-cwd `tools/search.ps1` /
`Invoke-FolderSearch.ps1` SigV4 with an allowed profile and need no agent key
file (`x-agent-api-key` is ignored at the gateway after FR #5086).

Do **not** wire this against production from CI without an explicit approval gate.

## 8. Point rclone (SQL host)

On the MSSQL host, mount the results bucket and set
`A_SEARCH_RCLONE_ROOT` to the bucket folder (LOCKED example letter **`X:`** -
ops may remap).

Step-by-step installable mount runbook (remote, mount, live/sandbox roots,
verify path, reboot persistence): [rclone-results.md](rclone-results.md)
**Installable mount runbook (FR-147)**. FR-124 scheme locks stay in that doc.

Workers already have `S3_RESULTS_BUCKET` + IAM from the stack (FR-130).

## Synth check (no deploy)

```bash
npm run synth
```

Template must show Secrets Manager dynamic references for JWT_* / MSSQL_* /
provider credentials - never a real password, API token, or JWT string.

## Lambda memorySize floors (FR-165)

Default Lambda memory (128MB) is too small for cold JWKS (`jose`) + AWS SDK
loads on entry fan-out. The stack sets explicit `memorySize` (not provisioned
concurrency - OOS):

| Function class | memorySize | Constant |
|----------------|------------|----------|
| Entry (`a-search-entry`) | **256** MB | `ENTRY_LAMBDA_MEMORY_MB` |
| Marketplace workers (amazon/ebay/...) | **256** MB | `WORKER_LAMBDA_MEMORY_MB` |
| Local/MSSQL workers (awin/impact/...) | **512** MB | `WORKER_MSSQL_LAMBDA_MEMORY_MB` |
| Maintainer + onboarding | **512** MB | `HEAVY_LAMBDA_MEMORY_MB` |

Pin: `tests/fr165-lambda-memory-size.test.js`. See `cdk/lib/a-search-stack.js`.

## 9. MSSQL network path - no-VPC + fixed egress (FR-149)

`ASearchStack` is **explicit no-VPC**: Lambdas use default AWS networking.
There are no `ec2.Vpc`, NAT gateway, or Security Group constructs in this
product stack. Cross-link: [environments.md](environments.md) **Network path
(FR-122)** --- **Chosen option LOCKED C** (on-box / **walrus** only; FR-3948).

**New-stack install path (FR-3948):** FR-122 **LOCKED C**. Do **not** open
SQL TCP/**1433** to AWS egress, do **not** pass `-c mssqlSecretArn` for the
new stack, and do **not** treat fixed egress allowlist as the install path.
walrus makes outbound HTTPS only (SQS / S3); AWS stays SQL-free for DB-backed
work. Sibling FRs remove Lambda MSSQL wiring.

**Historical (superseded) --- FR-122 option A fixed egress allowlist:** the
former installable path for off-box MSSQL from AWS workers/maintainer/onboarding
is retained below for audit only:

1. Confirm which Lambdas need MSSQL (maintainer, local/onboarding workers with
   `MSSQL_*` - not live marketplace amazon/ebay workers that stay SQL-free).
2. In the deploy account/region, identify the **egress IP set** AWS will present
   to the public internet (typically NAT Gateway Elastic IPs if you later add a
   VPC, or the documented regional Lambda egress behaviour for default
   networking). Record that set in the **ops** runbook only - **never** commit
   real CIDRs or private IPs into this repo.
3. On the IONOS edge or historical `WIN-MPRE8VI4U6U` host firewall, allow **SQL TCP**
   (usually **1433**) from that egress set only (least privilege). Opening the
   firewall is **ops** - out of scope for this repo (FR-149 / FR-122). **Do not
   do this for walrus / the new stack.**
4. Confirm `MSSQL_SERVER` / Secrets Manager MSSQL secret resolve from a worker
   and sandbox selftest returns `ok` or a classified `mssql_*` error (never a
   hang). See [endpoint-selftest.md](endpoint-selftest.md).
5. FR-122 now locks **C (on-box only)**; follow the FR-122 checklist in
   environments.md; do not invent VPC/VPN IaC in product git under this FR.

**Rejected for v0.1 installable:** shipping VPC/NAT/SG CDK; re-opening FR-122 A/B
without a new FR after the FR-3948 lock.

## 10. Lambda intake egress - measure + fail-soft (FR-158)

Same **no-VPC** networking as FR-149: Lambdas use default AWS egress for HTTPS
to `irc.ntsa.uk` (bobiverse intake). Cross-link:
[intake-on-exception.md](intake-on-exception.md) **Lambda egress to intake (FR-158)**.

1. **Measure** from a one-shot Lambda (or bastion) in the deploy account/region:
   `POST https://irc.ntsa.uk/bob/v1/intake` with a `do-not-file:` / probe title and
   confirm HTTP 202 (or documented success). Record pass/fail in the **ops**
   runbook only - never commit real egress CIDRs or private IPs here.
2. **Env override:** set Lambda env `A_SEARCH_INTAKE_URL` (preferred) or
   `BOB_INTAKE_URL` only when ops redirects intake; unset keeps the default URL.
   Implemented in `shared/intake/reportException.js` (`resolveIntakeUrl`).
3. **Fail-soft:** when `fetch` throws (DNS/timeout/TLS), `reportException`
   returns `{ ok: false, egressBlocked: true, code: 'intake_egress_blocked' }` and
   logs structured JSON to CloudWatch - not a silent swallow. Callers still
   return HTTP 500 / rethrow the original fatal.
4. Private intake proxy is **out of scope** for this FR.

## 11. Destroy / rollback (FR-163)

Teardown order, what `cdk destroy` deletes vs retains (results bucket
`RemovalPolicy.RETAIN`, SQL data, Secrets Manager), and redeploy notes:
**[destroy-rollback.md](destroy-rollback.md)**. Automated destroy from CI is
out of scope.

## Out of scope for this playbook

- Production deploy from a PR / CI approval gate (separate FR)
- CI auto-smoke against production without approval
- Automated `cdk destroy` from CI (see [destroy-rollback.md](destroy-rollback.md))
- Enabling stay-dark providers
- Creating sandbox DB DDL on IONOS - ops follow [sql/apply-ddl-runbook.md](sql/apply-ddl-runbook.md) (FR-146); agents do not execute DDL
- Opening IONOS firewall ports (ops; FR-149 / FR-122)

## Multi-region second stack (FR-191)

Active-passive (FR-190). Deploy a standby stack from the same source without renaming it:

```bash
npm run deploy -- -c account=ACCOUNT_ID -c region=eu-west-1 -c stage=standby -c includeRegionInNames=true
```

- `region` selects the AWS region for the stack (FR-141).
- `stage` adds the FR-156 name suffix.
- `includeRegionInNames=true` (or `regionSuffix=euwest1`) appends a sanitized region token so function/queue names and the stack id differ across regions (e.g. `a-search-entry-standby-euwest1`, stack `ASearchStack-standby-euwest1`).
- Default deploy (no stage / no includeRegionInNames) keeps primary names unchanged.

DNS / custom-domain failover is FR-193 ([multi-region-dns.md](multi-region-dns.md)). S3 results are **region-local** per stack (FR-192 LOCKED; no CRR).

## APartsGateway (FR #3968) --- standalone parts widget

Separate CDK app (`cdk/bin/parts-gateway.js`, stack id `APartsGateway`). Does **not**
modify or depend on `ASearchStack`. No MSSQL, no VPC, no Secrets Manager. Lambda
IAM is limited to Get/Put/List + object tagging on `arn:aws:s3:::a-clubs` and
`a-clubs/*`. CORS is hardcoded `allowOrigins: ['*']` (GET+OPTIONS; credentials
false) --- do not pass `-c corsOrigins=` (and do not use `resolveCorsOrigins` here).

Also creates SQS FIFO `a-clubs-new-folders.fifo` (+ DLQ), env
`A_CLUBS_FOLDER_EVENTS_QUEUE_URL`, and IAM user `a-search-redqueen-annotator`
(consume + S3 R/W). Host for `/parts` comes from the `Origin` header only (FR #3968). Embed
frames such as Wix `*.filesusr.com` resolve to the club domain (FR #4107);
ambiguous embeds return `400` `club_domain_unresolved`. Optional
`X-Parent-Origin` disambiguates when consistent with the frame host.

Full notes: [cdk/README-parts-gateway.md](../cdk/README-parts-gateway.md).

```bash
npm ci
npm run stage-parts-gateway
npx cdk synth --app "node cdk/bin/parts-gateway.js" APartsGateway \
  -c account=620257466932 -c region=eu-west-2

npx cdk deploy --app "node cdk/bin/parts-gateway.js" APartsGateway \
  -c requireDeployEnv=true \
  -c account=620257466932 -c region=eu-west-2
```

`npm run stage-parts-gateway` (FR #4078) writes a small `package.json` into the
Lambda asset and runs `npm install --omit=dev` for `@aws-sdk/client-s3` and
`@aws-sdk/client-sqs` so the full transitive tree is packaged (cherry-picking
`node_modules/@aws-sdk/*` from the repo root omits `@aws-sdk/checksums` and
breaks live `GET /parts`). Needs network on first stage.

a-clubs host-folder metadata identity is the Madeira checksum **userid** only
(not a sequential counter, and not a second metadata key). `GET /parts` returns
that `userid` field. The `{env}/x/{customerNumber}/` widget tree is a different
path and is unchanged. First request for a new host or GUID auto-creates the
`a-clubs/{hostkey}/` marker and `{hostkey}/{guid}/` seed files; repeats are
idempotent. Bob deploys after MRB PASS and merge.

## AAffiliates (FR #3999) --- standalone affiliates bucket + weekly download

Separate CDK app (`cdk/bin/affiliates.js`, stack id `AAffiliates`). Does **not**
modify or depend on `ASearchStack` or `APartsGateway`. Creates private bucket
`a-affiliates` (fallback name `a-search-affiliates` if taken), Node 20 Lambda,
and EventBridge `rate(7 days)`. IAM is limited to Get/Put/List/DeleteObject on
this bucket only. v1 uses Lambda; Fargate is a follow-up if size/time limits hit.

Full notes: [a-affiliates.md](a-affiliates.md) and
[cdk/README-affiliates.md](../cdk/README-affiliates.md).

```bash
npm ci
npm run stage-affiliates
npx cdk synth --app "node cdk/bin/affiliates.js" AAffiliates \
  -c account=620257466932 -c region=eu-west-2

npx cdk deploy --app "node cdk/bin/affiliates.js" AAffiliates \
  -c requireDeployEnv=true \
  -c account=620257466932 -c region=eu-west-2
```

## AMerchants (FR #4008) --- standalone merchants bucket + on-create/weekly download

Separate CDK app (`cdk/bin/merchants.js`, stack id `AMerchants`). Does **not**
modify or depend on `ASearchStack` or `APartsGateway`. Creates private bucket
`a-merchants` (fallback name `a-search-merchants` if taken), ObjectCreated Lambda
for immediate one-merchant download, and **one** weekly Node 20 Lambda
(EventBridge `rate(7 days)`) that covers `a-merchants` plus optional
`a-affiliates` via env `A_MERCHANTS_BUCKET` + `A_AFFILIATES_BUCKET`.

Full notes: [a-merchants.md](a-merchants.md) and
[cdk/README-merchants.md](../cdk/README-merchants.md).

```bash
npm ci
npm run stage-merchants
npx cdk synth --app "node cdk/bin/merchants.js" AMerchants \
  -c account=620257466932 -c region=eu-west-2

npx cdk deploy --app "node cdk/bin/merchants.js" AMerchants \
  -c requireDeployEnv=true \
  -c account=620257466932 -c region=eu-west-2
```

