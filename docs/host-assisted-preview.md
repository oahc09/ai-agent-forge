# Host-assisted preview, not product acceptance

## Authorization and original gates

On 2026-11-08 the user approved this specific prospective change:
continue M3 and subsequently feasible development using native agents in the current
environment as a **host-assisted preview**, while preserving original G2 and G8 as
not passed. This allows implementation and offline rehearsal out of the original
milestone order. It does not lower the original plan's acceptance thresholds.

G0/G1 retain their previously verified status. Original G2 remains blocked on actual
heterogeneous executors and OS isolation. Original G3–G7 are NOT_VERIFIED. G8 remains
NOT_VERIFIED. No real 72-hour/30-day trial, provider experiment, external repository
benchmark, upstream capability transfer, autonomous PR or merge is claimed.

No permission was granted for environment transfer, additional cloud tasks, paid
providers, new credentials, merges, deployment, or isolation bypass. None is required
by these fixture libraries. Native assistant service model/version/cost metadata is
not measured, and is not reported as free.

## Scope and trust boundary

These packages are library APIs for a trusted host and offline tests. The existing
CLI/daemon still runs only the fixed Fake worker. The new packages do not create a
new autonomous daemon, provider transport, OS boundary or GitHub write capability.
Never pass EventStore, SQLite handles, trusted callback objects, metadata admission,
review attestations or policy configuration to an untrusted candidate.

Distinct Coder/Validator/Reviewer callback roles are software contracts. Under one
OS identity they do not provide process, filesystem, credential or evaluator
isolation. Evidence digests bind bytes, not truth. Injected trusted verifiers must
actually inspect evidence; a positive label alone is not verification.

### M3 preview

`packages/autodev` and `packages/fusion` supply trusted-metadata intake, bounded DAG
scheduling and feedback, local candidate delivery/reconciliation records, and
explicitly audited routing/handoff contracts. The model/issue body never supplies
policy authority. Remote delivery is not executed by the package. Native developers
working on this repository are not counted as the product's AF-BOOTSTRAP-001 E2E.
Two real tasks with kill/recovery under isolated providers remain unverified.

### M4 preview

`packages/operations` provides:

- TriggerRouter: durable per-policy event deduplication and decisions. Observe is
  default. Auto yields ELIGIBLE only, never executes; a host runtime grant is still
  required. Metadata must come from authenticated host sources, not parsed prose.
- ProjectMemory: SQLite-backed, exact repo/branch/task/source-version capsule index
  reusing ContextBroker validation and trusted evidence verifier at ingestion and
  retrieval. TTL, archive and immutable IDs; inferred claims stay inferred. Search
  is deterministic substring ranking, not semantic retrieval. The twenty-fact test
  is a fixture-only recall measurement, not a broad retrieval quality claim.
- PilotLedger: frozen hashed protocol and ≥30 predefined task objectives/acceptance
  criteria, deduplicated claims, durable conservative budget reservations,
  approval-versus-guidance records, immutable outcomes and daily report hashes.
  Failed/blocked/timed-out/unresolved claims remain in the denominator. Outcomes are
  timestamped; late completion retains cost/denominator but cannot enter the numerator. Recorded
  guidance must set humanAssisted=true. Reservations are not refunded on failure.
  No real-provider mode exists: kind is fixture or host-assisted; claim is always
  NOT_VERIFIED even for a perfect accelerated thirty-day fixture. UTC only for now.

The ledger accepts host-observed records; it cannot independently prove costs,
independent review or wall-clock continuity. It does not schedule thirty days of
work or send notifications. Missing fully elapsed UTC-day reports are exposed in
summary(), today is not prematurely declared missing. No 72-hour soak was run.

### M5/M6 preview

`packages/radar` and `packages/evolution` are offline ingestion, provenance and
experiment metadata contracts. They do not fetch upstream code, invoke extraction
agents, run candidate code or perform production promotions. Synthetic fixture
sources are not ten observed real upstream sources. License attestations require
trusted review; no unlicensed upstream copying is authorized.

Search/controller and statistical fixture outputs do not prove real gain. Candidate
paths must stay outside policy/evaluator/kernel protections. Genuine provider-real
paired evaluation, preregistration, independent environments, hidden confirmation
sets, source inspection, ≥3 real transfers, and G8 statistical thresholds remain
unverified. Promotion/rollback proposal metadata is not a live runtime replacement.

### M7 partial rehearsal

A real local SQLite consistent backup/restore drill covers ten event-backed fixture
tasks and a preview trigger audit, preserving the source and replaying restored
projections. This is not disaster-recovery certification, deploy/upgrade migration,
a real external repository benchmark, release candidate approval or real combined
E2E. No GA/RC is released. See host-preview-runbook.md.

## Verification

Run `pnpm install --frozen-lockfile`, then `pnpm verify PREVIEW`.
Generated artifacts/PREVIEW and per-task preview evidence contain the exact commit,
working-tree cleanliness, logs/exit codes, environment and SHA-256 hashes. Every
preview task stays NOT_VERIFIED for original acceptance. Passing fixture tests is
not a waiver for real gates. Independent review is recorded separately.

### Run readback in a separate reviewer session

Copy the report directory to a private local directory that is not being
written by the producer. Supply the expected digest and identity from the
separate trusted handoff, not from the report in that directory:

```sh
node apps/cli/src/review-offline-evidence.ts \
  --bundle "$BUNDLE_DIR" --report-sha256 "$TRUSTED_REPORT_SHA256" \
  --run-id "$TRUSTED_RUN_ID" --task-id "$TRUSTED_TASK_ID" \
  --commit "$TRUSTED_FULL_COMMIT"
```

Use the directory's physical path (no symlink aliases). It must contain only
the flat report and its declared regular files. The reader does not open remote
resources, execute anything, or modify files. The CLI caps the report at 1 MiB,
artifacts at 8 MiB each and 32 MiB total, and the artifact count at 128. An
oversized bundle needs separate review; do not interpret it as corrupted.

| Exit | What it means |
| --- | --- |
| 0 | Evidence matches and the recorded checks passed |
| 2 | Evidence matches, but at least one recorded check failed |
| 1 | Evidence could not be verified, or arguments were invalid |

Every outcome keeps `productClaim: NOT_VERIFIED`. A digest proves matching
bytes, not that the recorded checks give an independent signer enough evidence.
