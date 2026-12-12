# Environment feedback and improvement plan

**Date:** 12 December 2026  
**Scope:** Developer/agent environment, tooling, deployment flow, and product improvements for SpaceCadet.

## Short answer

Yes — I am comfortable working in this environment, but it needs a few guardrails before it will feel routine.

| Area | Comfort | Summary |
|---|---:|---|
| Codebase structure and documentation | 8/10 | Clear pnpm/Turborepo monorepo, typed packages, useful ADRs/runbooks, and a defined CI gate. |
| Day-to-day web/API development | 8/10 | TypeScript, Vitest, Next.js, NestJS, Drizzle, and Neon fit together well. |
| Windows mobile/Android development | 4/10 | Workable, but long paths, pnpm junctions, Gradle downloads, and shell differences caused most friction. |
| Cloud deployment | 6/10 | GitHub + Vercel now works well. Render was closer to manual than the rest of the stack. |
| Overall | **7/10** | The code is approachable; the machine/toolchain configuration is what needs hardening. |

The main lesson from this session is that most failures were **environment and tooling failures**, not application-code failures.

## What worked well

### 1. The monorepo is understandable

The division between `apps/api`, `apps/web`, `apps/mobile`, `apps/worker`, `packages/domain`, and `packages/database` is sensible. Shared domain rules are separated from infrastructure code, which should age well.

Good existing foundations include:

- pnpm workspaces and Turborepo;
- strict TypeScript packages;
- Vitest at package level;
- a GitHub Actions gate covering install, build, typecheck, tests, web build, and secret scanning;
- ADRs for hosting, identity, payments, fees, search, queues, analytics, and media processing;
- operational runbooks and audit documents.

### 2. The cloud choices are sensible

Neon for Postgres, Render for the API/worker, and Vercel for Next.js are a practical combination for this stage. Putting Neon and Render in nearby European regions is reasonable for the initial East African launch.

The database setup also has the right separation:

- pooled connection for runtime;
- direct connection for migrations;
- embedded PGlite only as a local/test convenience;
- no embedded database in production.

### 3. GitHub-driven Vercel deployment now works

Once the GitHub connection was authorized, a normal push produced a successful production deployment. That is the correct long-term model: code in GitHub, deployment settings codified wherever possible, and no manual CLI-only deploys.

### 4. The agent tooling is effective

File search, structured reads, Git status, background processes, and browser verification helped diagnose build and deployment problems. The browser-preview fallback was particularly useful when the embedded preview was unavailable.

### 5. The project already thinks about trust

The precise verification language, explicit transaction modes, integer money handling, and separation of public/private media are strong product foundations. These are worth preserving as features expand.

## Main friction points

## 1. Windows long paths are the biggest mobile-build risk

**Severity: High**

React Native/CMake builds failed because the workspace path plus pnpm’s hashed `.pnpm` package directories exceeded the old Windows object-path limit:

```text
C:\Users\HomePC\Documents\002\spacecadet\...\node_modules\.pnpm\...
```

Enabling Windows long paths did not fully solve CMake/Ninja’s internal 250-character object-path limit.

### Temporary workaround used

The repository was copied to a shorter path:

```text
C:\sc\r
```

That works, but it creates risks:

- two copies of the repository can drift;
- pnpm junctions may still point to the original deep path;
- copied `node_modules` can convert junctions into ordinary directories;
- stale Gradle/CMake caches survive copies and confuse later builds.

### Recommended fix

Choose one primary strategy:

1. **Preferred for this Windows machine:** move the canonical checkout to a short path such as `C:\dev\spacecadet` or `C:\src\spacecadet`.
2. **Preferred for repeatable releases:** build Android with EAS Build or GitHub Actions, avoiding long local CMake paths entirely.
3. Keep local Gradle builds only as a diagnostic fallback.

Also add a preflight check that warns when the workspace path is too long for React Native native builds.

## 2. Shell behaviour is inconsistent

**Severity: High**

Commands behave differently depending on whether they are interpreted by `cmd.exe`, PowerShell, or Bash. Chained commands are particularly fragile because variables, quoting, current directory, and operators are processed differently.

Examples encountered:

- `cd /d ... && ...` being interpreted by the wrong shell;
- environment variables set with `set` not surviving as expected;
- `%VAR%` fragments being split incorrectly;
- `cwd` restrictions preventing direct execution in `C:\sc\...` through the normal tool path.

### Recommended fix

- Prefer Node-based cross-platform scripts under `scripts/` for multi-step operations.
- Avoid long chained shell commands in documentation and automation.
- Standardize on one documented shell for human instructions, while keeping implementation scripts in Node or batch files where necessary.
- Keep short wrapper scripts such as `scripts/build-apk-short.bat`, but document them as local workarounds rather than the main release process.

## 3. Native-build downloads need resilience

**Severity: Medium–high**

The Gradle wrapper timed out while downloading its distribution. The wrapper’s short read timeout made the flaky network a hard failure.

### Recommended fix

- Pre-warm Gradle, Android SDK, NDK, and pnpm caches after setup.
- Increase Gradle HTTP timeouts in project properties where appropriate.
- Cache Gradle distributions and dependencies in GitHub Actions.
- Prefer EAS/cloud Android builds for release artifacts so a local network stall does not block publishing.
- Record the expected Java, Gradle, Android SDK, build-tools, and NDK versions in one setup document.

## 4. Mobile release signing needs attention before public distribution

**Severity: High for production releases**

The generated Android build currently uses the debug signing configuration for release builds. That is appropriate for a local smoke test, but not for a public production identity.

### Recommended fix

- Configure a dedicated release keystore through EAS managed credentials or a secure CI secret store.
- Never commit the keystore or passwords.
- Automate `versionCode` increments.
- Produce signed release artifacts in CI/EAS and keep local debug-signed APKs clearly labelled as test builds.
- Document keystore backup/recovery ownership internally without recording secrets in the repository.

## 5. Generated Android sources need a clear policy

**Severity: Medium**

`expo prebuild` generated `apps/mobile/android`, but many generated files are currently untracked. That creates ambiguity: contributors cannot tell whether the folder should be committed, regenerated, or ignored.

### Recommended fix

Pick one policy and document it:

- **Continuous Native Generation (recommended):** ignore the generated `android/` directory, generate it during EAS/CI builds, and keep only intentional config plugins/scripts in version control.
- **Committed native project:** commit the native folder deliberately and add CI checks that it remains buildable.

Do not leave the folder in a permanent half-committed state.

## 6. Deployment configuration is not fully codified

**Severity: Medium**

Several important settings now live primarily in dashboards or were fixed through CLI operations:

- Vercel root directory, install command, and build command;
- Render environment variables and service connection;
- GitHub App authorizations;
- production API URL used by web and mobile.

### Recommended fix

- Keep the Render Blueprint in version control and documented.
- Add a deployment inventory/runbook listing every dashboard setting that cannot be represented in code.
- Add a small doctor/smoke script that verifies:
  - Vercel production URL responds;
  - Render `/api/v1/health` responds;
  - web can reach the API;
  - mobile environment points at the production API;
  - CORS origins match the deployed web origin.
- Use preview environments for pull requests where practical.

## 7. Render setup is more manual than GitHub/Vercel

**Severity: Medium**

Creating Render services from the CLI still depended on first connecting the GitHub repository in the Render dashboard. That is acceptable once, but it should be treated as setup state and documented.

### Recommended fix

- Complete the one-time Render GitHub connection.
- Create `spacecadet-api` and `spacecadet-worker` from the blueprint/script.
- Store secrets only in Render’s secret manager.
- Add a post-deploy health check to the runbook.
- Consider a GitHub Actions deploy/verification workflow after the blueprint exists.

## 8. Catalogue media should not live as many large files in Git

**Severity: Medium**

Shipping dozens of 1,600px catalogue images from `apps/web/public/catalogue` works, but it bloats Git history and deployment uploads. The failed direct Vercel upload demonstrated the practical cost.

### Recommended fix

- Move catalogue media to Cloudflare R2/S3 or another object store/CDN.
- Store object keys in `listing_media` and generate responsive image URLs.
- Produce thumbnails and compressed WebP/AVIF derivatives during upload/seed processing.
- Keep a provenance manifest for downloaded stock/Commons images with:
  - source URL;
  - author where available;
  - licence;
  - retrieval date;
  - listing/slot mapping.
- Optimize hero/cover images separately from gallery images.

This also aligns better with the existing ADR-009 media-processing direction.

## 9. Demo accounts are useful but must expire

**Severity: Medium–high before public launch**

Seeded demo accounts and the production dev-adapter opt-in are helpful for demonstrations, but they should not become an indefinite public back door.

### Recommended fix

- Keep demo credentials only in the gitignored local accounts file.
- Rotate the demo password per environment.
- Add a visible internal expiry/review date for `ALLOW_DEV_ADAPTER_IN_PRODUCTION`.
- Move to the planned OIDC provider before opening real seller/payment flows.
- Ensure the seller demo account cannot be mistaken for a verified real business.

## 10. Environment documentation has drifted in places

**Severity: Medium**

The project has good ADRs and reports, but status can be spread across `SPEC.md`, `PROGRESS.md`, audit reports, session notes, `.env.example`, and dashboard settings.

### Recommended fix

Create a small documentation index:

```text
docs/README.md
docs/environment.md
docs/deployment.md
docs/mobile-release.md
docs/database.md
docs/testing.md
```

Each page should answer one question quickly:

- How do I run this locally?
- Which environment variables are required?
- How do I deploy?
- How do I produce an Android release?
- How do I seed/reset data safely?
- What do I check when a build fails?

Mark historical session reports as historical so they are not mistaken for current instructions.

## 11. Local background processes can lock build artifacts

**Severity: Medium**

Long-running dev servers, Gradle daemons, and Java processes occasionally held files, producing confusing errors such as `EBUSY` during deployment file collection.

### Recommended fix

- Add a doctor script that reports processes listening on ports 3000 and 4000.
- Document safe restart commands for web/API/Gradle.
- Prefer stopping the specific process over killing every Java process.
- In CI, use clean runners so local locks do not affect release verification.

## 12. Generated and local files need a cleanup pass

**Severity: Low–medium**

The root `.gitignore` has duplicate/obsolete entries, and scratch/generated files can accumulate during agent-assisted work.

### Recommended fix

- Deduplicate `.gitignore` entries.
- Keep `!.env.example` explicit.
- Ensure `SEEDED-ACCOUNTS.md`, `.env.local`, `.vercel/`, and keystores are ignored.
- Add a repository hygiene script or CI check for unexpected untracked/generated files.
- Remove obsolete one-off scripts or label them clearly as historical utilities.

## Suggested additions prioritized

## P0 — Before a public launch

1. **Canonical short-path or cloud mobile build**
   - Move the Windows checkout to a short path, or make EAS/GitHub Actions the release builder.

2. **Production Android signing**
   - Dedicated release keystore, automated version code, signed AAB/APK pipeline.

3. **Complete Render production wiring**
   - API and worker services healthy, migrations applied, secrets set, CORS verified.

4. **Verify deployed environment variables**
   - Especially the API base URL embedded into the web build and the mobile app.

5. **Move media out of Git**
   - Object storage/CDN, responsive derivatives, licence/provenance manifest.

6. **Retire or time-box demo authentication**
   - Real OIDC path, or at minimum rotated credentials and an explicit review date.

7. **End-to-end production smoke test**
   - Home page, search, listing detail/gallery, login, enquiry, booking hold, and health endpoint.

## P1 — Reliability and release maturity

1. **GitHub Actions mobile release workflow**
   - Build on version tags, publish artifacts, and optionally attach the APK to a GitHub Release.

2. **Preview deployments and database branches**
   - Pull-request web previews and disposable Neon branches for migration testing.

1. **Observability**
   - Sentry or equivalent for web/API/mobile errors.
   - Structured logs with correlation IDs.
   - Uptime checks for the website and API health endpoint.
   - Neon backup/PITR verification drills.

4. **Browser end-to-end tests**
   - Playwright tests for critical journeys rather than relying only on API integration tests.

5. **Image pipeline**
   - Resize/compress on upload, generate thumbnails, strip metadata, moderate images, and prevent very large uploads.

6. **Dependency automation**
   - Dependabot or Renovate for npm, GitHub Actions, and infrastructure files.
   - Scheduled `pnpm audit` checks.

7. **Environment doctor**
   - One command that checks Node, pnpm, Java, Android SDK, Git remotes, ports, env files, and required cloud logins.

## P2 — Product and experience improvements

1. **Seller listing-quality score**
   - Prompt sellers to add photos, precise location, amenities, availability, and clear terms.

2. **Photo guidance and quality checks**
   - Minimum dimensions, duplicate detection, cover-photo recommendations, and moderation states.

3. **Better search**
   - Typo tolerance, Swahili/English synonyms, saved searches, alerts, and persisted filters.

4. **Map and locality discovery**
   - Clustered markers, locality landing pages, and SEO-friendly neighbourhood pages.

5. **Trust and safety**
   - Precise verification badges, report SLAs, seller response-time indicators, and clear fee/deposit explanations.

6. **Communication**
   - Email/SMS/WhatsApp notifications, seller inbox triage, conversation assignment, and reminder workflows.

7. **Mobile polish**
   - Offline saved listings, skeleton loading, image placeholders, deep links/app links, and cached recent searches.

8. **Analytics with privacy controls**
   - Privacy-friendly product analytics, funnel tracking for search → listing → enquiry → booking, and admin reporting.

9. **Accessibility checks**
   - Automated contrast/keyboard checks, descriptive alt text for listing imagery, and screen-reader testing for gallery/search flows.

## Recommended development-environment setup

For future sessions on this machine, I recommend the following baseline:

```text
C:\dev\spacecadet          canonical checkout, short path
Node LTS                    recorded in .node-version / engines
pnpm via Corepack           packageManager field already present
Java 17                     for Android/Gradle
Android SDK 35 + build-tools
LongPathsEnabled = true     helpful, but not sufficient by itself
GitHub CLI authenticated    done
Vercel CLI authenticated    done
Render CLI authenticated    done
Neon access                 done
```

Add a repository script similar to:

```bash
pnpm doctor
pnpm env:check
pnpm dev:all
pnpm db:reset:local
pnpm smoke:production
```

The exact names are less important than having one documented, cross-platform entry point.

## What I would change first

If we spend one focused improvement cycle, I would do this in order:

1. Move or standardize the checkout path and decide the Android generation/signing policy.
2. Finish Render and verify the complete production path: Vercel → Render API → Neon.
3. Move catalogue images to object storage and add responsive derivatives.
4. Add a production smoke test to CI or a scheduled GitHub Action.
5. Time-box demo auth and schedule the real identity provider.
6. Add `docs/README.md` plus short environment/deployment/mobile runbooks.

## Bottom line

I am comfortable continuing in this environment. The application architecture is coherent, the important cloud services are already chosen, and the repository contains enough documentation and automation to work safely.

The environment becomes much stronger if we remove Windows path fragility, codify deployment settings, professionalize Android release signing, and stop treating the local machine as the only release builder. Those are infrastructure improvements — the product/code foundation is already in good shape.
