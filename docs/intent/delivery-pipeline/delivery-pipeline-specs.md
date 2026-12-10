# Delivery Pipeline — EARS Specs

Design: `delivery-pipeline-design.md`

## Workflows

- [x] **PIPE-WF-001**: The pull-request workflow (`pull-request.yml`, on pull requests to `main` when opened, synchronized, or reopened) shall call `build-and-test.yml` and then `deploy.yml` with environment `qa`; the main workflow (`main.yml`, on pushes to `main`) shall call `build-and-test.yml` and then `deploy.yml` with environment `prod`.
- [x] **PIPE-WF-002**: The pull-request workflow shall run its Build and Test in concurrency group `build-and-test-{pull request number}` with `cancel-in-progress: true`, and each workflow shall run its deploy in concurrency group `deploy-{environment}` with `cancel-in-progress: false`.
- [x] **PIPE-WF-003**: The pipeline shall run Build, Test, Deploy, and Smoke Test in that order, each starting only if the previous one succeeded.
- [x] **PIPE-WF-004**: Every pipeline workflow's default permissions shall be `contents: read`, with `id-token: write` granted only to the deploy job and to the caller jobs that run it.
- [x] **PIPE-WF-005**: The pipeline shall pin every third-party action to a full commit SHA, check out without persisting credentials, take the Node.js version from `.nvmrc`, install dependencies with `npm ci`, and set `timeout-minutes` on every job.

## Build

- [x] **PIPE-BUILD-001**: The Build stage shall type-check, lint with zero warnings allowed, check formatting, and build the app with placeholder QA profile values that pass Profile Config's validation, failing on the first step that fails.
- [x] **PIPE-BUILD-002**: If a bundle built by the Build stage or the Deploy stage contains the text `dotnet user-jwts`, then that stage shall fail.
- [x] **PIPE-BUILD-003**: The Deploy stage shall build the bundle with `VITE_PROFILE` set to the environment's profile (`QA` for `qa`, `PROD` for `prod`) and the Cognito values from the environment's variables, and publish exactly the bundle it built.

## Test

- [x] **PIPE-TEST-001**: The Test stage shall run the unit and component tests with V8 coverage and fail if line, branch, function, or statement coverage is below 90%.
- [x] **PIPE-TEST-002**: When the tests have run, whether or not they passed, the Test stage shall upload the coverage report as the `coverage` artifact and write its summary to the job summary.

## Deploy

- [x] **PIPE-DEPLOY-001**: When the pull-request workflow was triggered by a pull request from a fork, the pipeline shall skip Deploy and Smoke Test.
- [x] **PIPE-DEPLOY-002**: The Deploy stage shall obtain AWS credentials only by assuming `vars.AWS_ROLE_ARN` in `vars.AWS_REGION` through GitHub OIDC.
- [x] **PIPE-DEPLOY-003**: The Deploy stage shall upload hashed assets under `assets/` with `Cache-Control: public, max-age=31536000, immutable`, then the other files except `index.html` with `Cache-Control: no-cache`, then `index.html` with `Cache-Control: no-cache`, deleting nothing while uploading.
- [x] **PIPE-DEPLOY-004**: After uploading, the Deploy stage shall write the release's `assets/` keys to `.releases/{commit-sha}.json` and record that SHA in `.releases/current`, keeping the SHA it replaced as the previous release.
- [x] **PIPE-DEPLOY-005**: The Deploy stage shall delete only the `assets/` keys listed in neither the current nor the previous release's manifest, and shall delete nothing when there is no previous release.
- [x] **PIPE-DEPLOY-006**: The Deploy stage shall invalidate `/index.html` and `/` on `vars.CLOUDFRONT_DISTRIBUTION_ID` and wait for the invalidation to complete.

## Smoke test

- [x] **PIPE-SMOKE-001**: The Smoke Test stage shall open `vars.APP_URL` with Playwright, using no credentials, and verify that the landing page shows "View demo".
- [x] **PIPE-SMOKE-002**: The Smoke Test stage shall choose "View demo" and verify that the `/v1/demo-tenants` request completed with `200`.
- [x] **PIPE-SMOKE-003**: When `/v1/demo-tenants` lists at least one demo tenant, the Smoke Test stage shall pick the first demo tenant if a picker appears, and verify that the page reaches a URL under `/demo/{tenantId}/` with a visible page heading and that at least one `/v1/tenants/{tenantId}/…` request completed with `200`.
- [x] **PIPE-SMOKE-004**: The Smoke Test stage shall retry each check for up to 2 minutes before failing, and on failure upload the Playwright trace as the `smoke-trace` artifact.
- [x] **PIPE-SMOKE-005**: When `/v1/demo-tenants` lists no demo tenants, the Smoke Test stage shall verify that the page shows "No demo is available right now", skip the reporting dimension checks, and note the skip in the job summary.
- [x] **PIPE-SMOKE-006**: The Smoke Test stage shall verify that no request carried an `Authorization` header and that the page raised no uncaught exceptions.
- [x] **PIPE-SMOKE-007**: If the Smoke Test stage fails, then the pipeline shall fail the workflow and leave the deployed release in place.
