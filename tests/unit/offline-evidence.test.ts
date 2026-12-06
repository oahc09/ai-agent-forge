import {expect, it} from 'vitest';
import {createReport, sha256, verifyOfflineEvidence} from '../../packages/observability/src/index.ts';
import type {ValidationReport} from '../../packages/observability/src/index.ts';

const bytes = (report: ValidationReport) => Buffer.from(JSON.stringify(report, null, 2) + '\n');
function fixture(passed = true) {
  const artifacts = new Map([
    ['environment.json', Buffer.from('{"node":"24"}\n')],
    ['build.log', Buffer.from('fixture completed\n')],
    ['tests.json', Buffer.from('[]\n')],
  ]);
  const report = createReport({
    runId:'run-1', taskId:'PREVIEW', evaluatedCommit:'a'.repeat(40), benchmarkVersion:'T0-v1',
    environmentDigest:sha256(artifacts.get('environment.json')!),
    checks:[{name:'build',passed,evidencePath:'build.log'}],
    artifactHashes:Object.fromEntries([...artifacts].map(([name, data]) => [name, sha256(data)])),
  });
  return {artifacts, report};
}
function pin(report: ValidationReport, reportSha256 = sha256(bytes(report))) {
  return {reportSha256,runId:report.runId,taskId:report.taskId,evaluatedCommit:report.evaluatedCommit};
}
it.each([true, false])('verifies exact evidence without elevating a %s check outcome', passed => {
  const {report, artifacts} = fixture(passed);
  expect(verifyOfflineEvidence(bytes(report), artifacts, pin(report))).toEqual({
    integrityVerified:true,checksPassed:passed,checkedArtifacts:3,productClaim:'NOT_VERIFIED',
  });
});
it('rejects a changed receipt, unexpected run, or unexpected source commit', () => {
  const {report, artifacts} = fixture();
  expect(() => verifyOfflineEvidence(bytes({...report, generatedAt:'2026-12-06T03:04:05Z'}), artifacts, pin(report))).toThrow(/digest/);
  expect(() => verifyOfflineEvidence(bytes(report), artifacts, {...pin(report),runId:'other'})).toThrow(/identity/);
  expect(() => verifyOfflineEvidence(bytes(report), artifacts, {...pin(report),evaluatedCommit:'b'.repeat(40)})).toThrow(/identity/);
});
it('rejects missing, extra, changed, and incorrectly bound environment bytes', () => {
  const {report, artifacts} = fixture();
  expect(() => verifyOfflineEvidence(bytes(report), new Map([...artifacts].slice(0,2)), pin(report))).toThrow(/inventory/);
  expect(() => verifyOfflineEvidence(bytes(report), new Map([...artifacts,['extra',Buffer.from('')]]), pin(report))).toThrow(/inventory/);
  const changed = new Map(artifacts).set('build.log',Buffer.from('different\n'));
  expect(() => verifyOfflineEvidence(bytes(report), changed, pin(report))).toThrow(/digest/);
  const wrongEnv = {...report, environmentDigest:sha256('other')};
  expect(() => verifyOfflineEvidence(bytes(wrongEnv), artifacts, pin(wrongEnv))).toThrow(/environment/);
});
it('rejects inconsistent check outcomes and unhashed check logs', () => {
  const {report, artifacts} = fixture();
  const falseSummary = {...report,passed:false};
  expect(() => verifyOfflineEvidence(bytes(falseSummary), artifacts, pin(falseSummary))).toThrow(/summary/);
  const missingCheck = {...report,checks:[{name:'build',passed:true,evidencePath:'missing.log'}]};
  expect(() => verifyOfflineEvidence(bytes(missingCheck), artifacts, pin(missingCheck))).toThrow(/hashed evidence/);
});
