---
parent: high-level-design
prefix: PIPE
---

# Delivery Pipeline

## Context and Design Philosophy

Every pull request is built, tested, deployed to QA, and smoke-tested there; every commit to `main` goes through the same stages to PROD. The pipeline is GitHub Actions, and each stage gates the next: Build → Test → Deploy → Smoke Test.

Principles:

- **One pipeline, two targets.** QA and PROD call the same reusable workflows with a different GitHub Environment, so what is verified in QA is what runs in PROD.
- **Checks need no environment; bundles do.** Build and Test check the code with no environment's values and no AWS access, so fork pull requests get them too. Each profile's bundle carries that profile's Cognito values, so Deploy builds the bundle in its environment and publishes exactly what it built.
- **No standing credentials.** AWS access is short-lived through GitHub OIDC; nothing secret is stored for any stage.
- **Deploys never break open tabs, and never stop halfway.** Assets from the previous release stay available after a deploy, so a user mid-session can still load lazily loaded chunks; and a deploy that has started is never cancelled.
- **Shaped like the other OpEx repositories.** The workflow files, job names, action pins, and variable names follow `opex-collector-worker` and `opex-aggregator-worker`, so one reading of any OpEx pipeline carries over.

## Workflows

| File | Trigger | Calls |
|---|---|---|
| `.github/workflows/pull-request.yml` | `pull_request` to `main` (`opened`, `synchronize`, `reopened`) | `build-and-test.yml`, then `deploy.yml` with `environment: qa` |
| `.github/workflows/main.yml` | `push` to `main` | `build-and-test.yml`, then `deploy.yml` with `environment: prod` |
| `.github/workflows/build-and-test.yml` | `workflow_call` | — |
| `.github/workflows/deploy.yml` | `workflow_call` with input `environment` | — |

- Every workflow's default permissions are `contents: read`. Only the `deploy` job in `deploy.yml` adds `id-token: write`, and only the callers' `deploy` jobs grant it.
- Third-party actions are pinned to a full commit SHA, with the version in a trailing comment. Checkout uses `persist-credentials: false`.
- The Node.js version comes from `.nvmrc`; dependencies install with `npm ci`, using the npm cache keyed on `package-lock.json`.
- Every job sets `timeout-minutes`.

### Concurrency

| Caller job | Group | `cancel-in-progress` |
|---|---|---|
| `pull-request.yml` → `build-and-test` | `build-and-test-{pull request number}` | `true` |
| `pull-request.yml` → `deploy` | `deploy-qa` | `false` |
| `main.yml` → `deploy` | `deploy-prod` | `false` |

A newer commit on a pull request cancels that pull request's Build and Test. Deploys to one environment run one at a time and a running deploy is never cancelled; GitHub keeps at most one waiting deploy per group, so a newer waiting deploy replaces an older waiting one. The group is set on the caller's `deploy` job, which runs all of `deploy.yml`, so it holds through the smoke test: one run's smoke test never checks another run's release.

### Fork pull requests

A fork's pull request gets no OIDC token, so `pull-request.yml` runs `deploy` only when `github.event.pull_request.head.repo.full_name == github.repository`. Forks get Build and Test only.

## Stages

### Build and Test — `build-and-test.yml`

One job, `build-and-test`, with these steps in order; the first failing step fails the job:

1. Checkout, set up Node.js, `npm ci`.
2. `npm run typecheck`
3. `npm run lint` — ESLint with `--max-warnings 0`, including the import-boundary rules.
4. `npm run format:check` — Prettier.
5. **Build check**: `npm run build` with placeholder QA values in valid shapes (`VITE_PROFILE=QA`, a region, two distinct pool IDs prefixed with that region, and two client IDs, none of them a real pool's). It proves the app bundles under a deployed profile; the bundle is not kept. A pipeline test runs these values through Profile Config's validation, so a change to its rules fails a test before it fails CI.
6. **Bundle guard** on the build check's output (below).
7. `npm run test:coverage` — Vitest with V8 coverage; line, branch, function, and statement thresholds of 90% each, configured in `vitest.config.ts`. Below threshold fails the job.
8. Always, after the tests ran: upload `coverage/` as the `coverage` artifact, and write the coverage summary table to the job summary.

### Deploy — `deploy.yml`, job `deploy`

Runs in the GitHub Environment named by the `environment` input.

1. Checkout, set up Node.js, `npm ci`.
2. `npm run build` with `VITE_PROFILE` set to the environment's profile (`qa` → `QA`, `prod` → `PROD`) and the Cognito values from the environment's variables. Profile Config's validation fails the build on any invalid value.
3. **Bundle guard** on `dist/`.
4. Assume `vars.AWS_ROLE_ARN` in `vars.AWS_REGION` via `aws-actions/configure-aws-credentials` (OIDC).
5. **Publish** `dist/` to `vars.S3_BUCKET` (below).
6. Create a CloudFront invalidation for `/index.html` and `/` on `vars.CLOUDFRONT_DISTRIBUTION_ID`, and wait for it to complete.

### Publish

Run by `scripts/publish.sh` with the bucket, the `dist/` directory, and the commit SHA. Keys are the paths under `dist/`.

1. Upload hashed assets (`assets/**`) with `Cache-Control: public, max-age=31536000, immutable`, deleting nothing.
2. Upload every other file except `index.html` with `Cache-Control: no-cache`.
3. Upload `index.html` with `Cache-Control: no-cache`. Assets go first so that a browser given the new `index.html` always finds what it references.
4. Write `.releases/{commit-sha}.json`, the list of this release's keys under `assets/`.
5. Read `.releases/current` (the SHA of the release before this one, if any), then write this release's SHA to it.
6. Delete every key under `assets/` that is listed in neither this release's manifest nor the previous release's. With no previous release, delete nothing.

The keep-or-delete decision is a pure function, `scripts/releaseAssets.ts`, given the bucket's asset keys and the two manifests; `publish.sh` does only the S3 reads and writes around it.

### Bundle guard

`scripts/checkBundle.ts` fails when any file under the given directory contains `dotnet user-jwts`, the LOCAL sign-in adapter's marker text, so a LOCAL adapter that escapes build-time elimination stops the pipeline instead of reaching an environment.

### Smoke Test — `deploy.yml`, job `smoke-test`

Needs `deploy`; runs in the same GitHub Environment to read `vars.APP_URL`. Installs Playwright's Chromium and runs `npm run smoke`, a Playwright test in `smoke/` against `APP_URL`, with no credentials:

1. The landing page loads and shows "View demo".
2. "View demo" requests `/v1/demo-tenants`, which completes with `200`; this proves the app reaches `opex-web-api` through CloudFront.
3. When the list has demo tenants: choosing the first demo tenant if a picker appears, the page reaches a URL under `/demo/{tenantId}/` with a visible page heading, and at least one `/v1/tenants/{tenantId}/…` request completes with `200`. No particular chart has to draw, since a demo tenant may have no data in the default range.
4. When the list is empty: the page shows "No demo is available right now", and the reporting checks are skipped with a note in the job summary rather than failed. An environment may have no demo tenant yet; the app and API are still verified by checks 1 and 2.
5. No request carried an `Authorization` header, and the page raised no uncaught exceptions (Playwright's `pageerror`). Console messages are not counted: Chromium logs failed requests and retries there too.

A failed smoke test fails the workflow but does not undo the deploy: the environment keeps the new release until a revert is deployed (see Rollback).

Each check retries for up to 2 minutes to absorb CloudFront propagation. On failure, the Playwright trace is uploaded as the `smoke-trace` artifact and the workflow fails.

## Environment Values

Set on the `qa` and `prod` GitHub Environments to the values `opex-infra-cdk` outputs. All are variables, not secrets.

| Variable | Source in `opex-infra-cdk` | Used by |
|---|---|---|
| `AWS_REGION` | WebUi stack `Region` | Deploy |
| `AWS_ROLE_ARN` | CI/CD stack `WebUiDeployRoleArn` | Deploy |
| `S3_BUCKET` | WebUi stack `BucketName` | Deploy |
| `CLOUDFRONT_DISTRIBUTION_ID` | WebUi stack `DistributionId` | Deploy |
| `APP_URL` | WebUi stack `AppUrl` | Smoke Test |
| `COGNITO_REGION` | WebUi stack `Region` (one region holds every stack) | Deploy (as `VITE_COGNITO_REGION`) |
| `MAIN_USER_POOL_ID`, `MAIN_USER_POOL_CLIENT_ID` | Identity stack `MainUserPoolId`, `MainAppClientId` | Deploy (as `VITE_*`) |
| `ADMIN_USER_POOL_ID`, `ADMIN_USER_POOL_CLIENT_ID` | Identity stack `AdminUserPoolId`, `AdminAppClientId` | Deploy (as `VITE_*`) |

The deploy role trusts this repository's runs in the GitHub Environment named after the target (`qa`, `prod`), and allows only listing, reading, writing, and deleting objects in the SPA bucket and creating and reading invalidations on its distribution.

## Code Layout and Pipeline Checks

| Path | Holds |
|---|---|
| `.github/workflows/` | The four workflows |
| `scripts/` | `publish.sh`, `releaseAssets.ts`, `checkBundle.ts`, `coverageSummary.ts`, and their tests; the TypeScript scripts run directly on Node.js, which strips their types |
| `smoke/` | The Playwright smoke test and its configuration (`npm run smoke`) |

Pipeline code stays out of `src/`, which holds only the app and its architecture rules. Vitest runs `scripts/**/*.test.ts` alongside the app's tests, but coverage is measured on `src/` only, so the 90% threshold keeps meaning the app. Type-check, lint, and format checks cover `scripts/` and `smoke/`.

`scripts/workflows.test.ts` reads the workflow files and checks the rules above that a reviewer could miss: triggers, the calls and their environments, concurrency, permissions, the fork condition, SHA pins, timeouts, and step order. Unit tests cover `releaseAssets.ts` and `checkBundle.ts`. The smoke test is checked only by running against a deployed environment.

## Rollback

A bad release is rolled back by reverting its pull request; the revert's merge to `main` runs the pipeline and deploys the previous code. Because the previous release's assets are kept, a re-run of an earlier `main` workflow is also safe.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Workflow structure | `pull-request.yml` and `main.yml` calling reusable `build-and-test.yml` and `deploy.yml` | One reusable pipeline workflow called by `qa.yml` and `prod.yml`; two independent workflows | QA and PROD cannot drift in their stages, and the layout matches the other OpEx repositories. |
| Where the deployed bundle is built | In `deploy`, inside the target environment | In Build, reading the target environment's variables, and deploying that artifact | Bundles differ by profile anyway; building in Build would make every Build a GitHub deployment and give fork runs the environment's variables. Deploy repeats the configuration check and bundle guard on what it publishes. |
| Concurrency | Cancel a pull request's superseded Build and Test; never cancel a running deploy | Latest wins, cancelling deploys too | A deploy cancelled between assets and `index.html` leaves the environment half-released. |
| Asset retention | Keep current and previous release's hashed assets; prune the rest | `aws s3 sync --delete`; never delete; S3 lifecycle expiry | `--delete` breaks open tabs loading lazy chunks; never deleting grows without bound; age-based expiry can delete live assets that are unchanged across releases. |
| Invalidation scope | `index.html` and `/` only | `/*` | Hashed assets are immutable by name; invalidating everything costs time and evicts cached assets for nothing. |
| Smoke-test identity | Demo only, no credentials | A named test user | Needs no secrets and cannot change data or notify the administrator (HLD). |
| Smoke test with no demo tenant | Skip the reporting checks, still verify the app and `/v1/demo-tenants` | Fail; seed a demo tenant from the pipeline | Whether an environment has a demo tenant is data, not a property of the release; the pipeline has no write access to the API. |
| Smoke failure | Fail the workflow; keep the release | Restore the previous `index.html` automatically | Rollback by revert keeps one path for every bad release; an automatic restore would leave `main` and the environment disagreeing. |
| Bundle guard | Search the bundle for the LOCAL adapter's marker text | Trust build-time elimination | Dead-code elimination is easy to break silently; a search makes it a failing check. |
| Role variable name | `AWS_ROLE_ARN` | `DEPLOY_ROLE_ARN`, `AWS_DEPLOY_ROLE_ARN` | The name `opex-collector-worker` and `opex-aggregator-worker` use. |

## Open Questions & Future Decisions

### Deferred
1. Whether deployed environments also get an automated sign-in check (HLD open question).
2. Whether merging requires the pull-request workflow to pass (branch protection is a repository setting, outside this repo's files).
3. Generating API types from a committed OAS snapshot before type-check, once the API Client's snapshot and generation script exist.

## References

- `docs/high-level-design.md` — Delivery pipeline; Key Design Decisions 11–13
- `docs/intent/profile-config/profile-config-design.md` — build-time variables and validation
- `opex-infra-cdk` — the WebUi and CI/CD stacks: bucket, distribution, deploy role, and their outputs
- `opex-collector-worker/.github/workflows/` — the shape these workflows follow
