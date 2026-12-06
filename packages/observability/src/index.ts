import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
export interface Check { name: string; passed: boolean; evidencePath: string }
export interface ValidationReport {
  schemaVersion: 1; runId: string; taskId: string; evaluatedCommit: string;
  benchmarkVersion: string; environmentDigest: string; passed: boolean;
  checks: Check[]; artifactHashes: Record<string,string>; generatedAt: string;
  evidenceKind: 'offline-fixture'; productClaim: 'NOT_VERIFIED';
}
export function sha256(bytes: string | Buffer): string { return createHash('sha256').update(bytes).digest('hex'); }
export function createReport(input: Omit<ValidationReport,'schemaVersion'|'passed'|'generatedAt'|'evidenceKind'|'productClaim'>): ValidationReport {
  for (const key of ['runId','taskId','benchmarkVersion','environmentDigest'] as const) {
    if (!input[key].trim()) throw new Error(`Missing ${key}`);
  }
  if (!/^[a-f0-9]{40}$/.test(input.evaluatedCommit)) throw new Error('Full evaluated commit required');
  if (!/^[a-f0-9]{64}$/.test(input.environmentDigest)) throw new Error('Environment digest must be SHA-256');
  if (input.checks.length === 0) throw new Error('Empty validation is not a pass');
  for (const check of input.checks) {
    if (typeof check.passed !== 'boolean') throw new Error('Check outcome must be boolean');
    if (!check.name.trim() || !check.evidencePath.trim() || !/^[a-f0-9]{64}$/.test(input.artifactHashes[check.evidencePath] ?? '')) throw new Error('Every check requires hashed evidence');
  }
  return {...structuredClone(input), schemaVersion:1, passed:input.checks.every(c=>c.passed),
    generatedAt:new Date().toISOString(), evidenceKind:'offline-fixture', productClaim:'NOT_VERIFIED'};
}
export function writeReportExclusive(path: string, report: ValidationReport): void {
  writeFileSync(path, JSON.stringify(report,null,2)+'\n', {flag:'wx',mode:0o600});
}

export interface OfflineEvidencePin {
  reportSha256: string;
  evaluatedCommit: string;
  runId: string;
  taskId: string;
}
export interface OfflineEvidenceVerification {
  integrityVerified: true;
  checksPassed: boolean;
  checkedArtifacts: number;
  productClaim: 'NOT_VERIFIED';
}

const digestPattern = /^[a-f0-9]{64}$/;
const localArtifactName = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Verify already-read bytes against a separately trusted receipt and an exact artifact set.
 * No filesystem lookup, execution, real-provider attestation, or product sign-off. */
export function verifyOfflineEvidence(
  reportBytes: Buffer,
  artifacts: ReadonlyMap<string, Buffer>,
  expected: OfflineEvidencePin,
): OfflineEvidenceVerification {
  if (reportBytes.length > 1024 * 1024 || !digestPattern.test(expected.reportSha256) ||
      sha256(reportBytes) !== expected.reportSha256) throw new Error('Offline evidence report digest mismatch');

  const report: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(reportBytes));
  // Match the on-disk format emitted by writeReportExclusive, including no duplicate keys.
  if (!record(report) || !reportBytes.equals(Buffer.from(JSON.stringify(report, null, 2) + '\n')) ||
      report.schemaVersion !== 1 || report.evidenceKind !== 'offline-fixture' ||
      report.productClaim !== 'NOT_VERIFIED' || typeof report.passed !== 'boolean' ||
      typeof report.evaluatedCommit !== 'string' || !/^[a-f0-9]{40}$/.test(report.evaluatedCommit) ||
      report.evaluatedCommit !== expected.evaluatedCommit || report.runId !== expected.runId || report.taskId !== expected.taskId ||
      typeof report.runId !== 'string' || !report.runId.trim() || typeof report.taskId !== 'string' || !report.taskId.trim() ||
      typeof report.benchmarkVersion !== 'string' || !report.benchmarkVersion.trim() ||
      typeof report.generatedAt !== 'string' || !Number.isFinite(Date.parse(report.generatedAt)) ||
      typeof report.environmentDigest !== 'string' || !digestPattern.test(report.environmentDigest) ||
      !Array.isArray(report.checks) || report.checks.length === 0 ||
      !record(report.artifactHashes)) throw new Error('Invalid offline evidence report identity or format');

  const entries = Object.entries(report.artifactHashes);
  if (entries.length !== artifacts.size || report.artifactHashes['environment.json'] !== report.environmentDigest)
    throw new Error('Offline artifact inventory or environment mismatch');
  for (const [name, digest] of entries) {
    const bytes = artifacts.get(name);
    if (!localArtifactName.test(name) || name === 'report.json' ||
        typeof digest !== 'string' || !digestPattern.test(digest) ||
        !Buffer.isBuffer(bytes) || sha256(bytes) !== digest)
      throw new Error('Offline artifact digest or inventory mismatch');
  }

  const checkNames = new Set<string>();
  let checksPassed = true;
  for (const check of report.checks as unknown[]) {
    if (!record(check) || typeof check.name !== 'string' || !check.name.trim() || checkNames.has(check.name) ||
        typeof check.passed !== 'boolean' || typeof check.evidencePath !== 'string' ||
        !Object.hasOwn(report.artifactHashes, check.evidencePath))
      throw new Error('Invalid offline check or missing hashed evidence');
    checkNames.add(check.name);
    checksPassed &&= check.passed;
  }
  if (report.passed !== checksPassed) throw new Error('Offline check summary mismatch');
  return {integrityVerified:true, checksPassed, checkedArtifacts:entries.length, productClaim:'NOT_VERIFIED'};
}
