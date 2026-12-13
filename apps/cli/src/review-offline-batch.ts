#!/usr/bin/env node
import {lstatSync, realpathSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {sha256, type OfflineEvidencePin} from '../../../packages/observability/src/index.ts';
import {readBoundedFile, reviewBundle} from './review-offline-evidence.ts';

const maxManifestBytes = 64 * 1024;
const maxBundles = 32;
const digest = /^[0-9a-f]{64}$/;
const commit = /^[0-9a-f]{40}$/;
const flat = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const identity = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$/;
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const hasKeys = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
type BundlePin = OfflineEvidencePin & {bundle: string};
type Status = 'PASS' | 'CHECK_FAILED' | 'INVALID';

export function parsePinnedBatch(bytes: Buffer, manifestSha256: string): BundlePin[] {
  if (bytes.length > maxManifestBytes || !digest.test(manifestSha256) || sha256(bytes) !== manifestSha256)
    throw Error('Batch manifest digest or size mismatch');
  const manifest: unknown = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes));
  if (!record(manifest) || !bytes.equals(Buffer.from(JSON.stringify(manifest, null, 2) + '\n')) ||
      !hasKeys(manifest, ['schemaVersion', 'bundles']) || manifest.schemaVersion !== 1 ||
      !Array.isArray(manifest.bundles) || manifest.bundles.length < 1 || manifest.bundles.length > maxBundles) {
    throw Error('Invalid batch manifest');
  }
  const directories = new Set<string>();
  const subjects = new Set<string>();
  return (manifest.bundles as unknown[]).map(row => {
    if (!record(row) || !hasKeys(row, ['bundle','reportSha256','evaluatedCommit','runId','taskId']) ||
        typeof row.bundle !== 'string' || !flat.test(row.bundle) ||
        typeof row.reportSha256 !== 'string' || !digest.test(row.reportSha256) ||
        typeof row.evaluatedCommit !== 'string' || !commit.test(row.evaluatedCommit) ||
        typeof row.runId !== 'string' || !identity.test(row.runId) ||
        typeof row.taskId !== 'string' || !identity.test(row.taskId)) throw Error('Invalid batch manifest row');
    const directory = row.bundle.toLowerCase();
    const subject = JSON.stringify([row.evaluatedCommit,row.runId,row.taskId]);
    if (directories.has(directory) || subjects.has(subject)) throw Error('Duplicate batch manifest row');
    directories.add(directory);
    subjects.add(subject);
    return {bundle:row.bundle,reportSha256:row.reportSha256,evaluatedCommit:row.evaluatedCommit,runId:row.runId,taskId:row.taskId};
  });
}

export function reviewOfflineBatch(rootPath: string, manifestPath: string, manifestSha256: string) {
  const pins = parsePinnedBatch(readBoundedFile(resolve(manifestPath),maxManifestBytes),manifestSha256);
  const root = resolve(rootPath);
  if (!lstatSync(root).isDirectory() || realpathSync(root) !== root) throw Error('Use a real batch directory without path aliases');
  const counts = {PASS:0, CHECK_FAILED:0, INVALID:0};
  const bundles = pins.map(({bundle,...pin}) => {
    let status: Status;
    let checkedArtifacts = 0;
    try {
      const checked = reviewBundle(join(root,bundle),pin);
      status = checked.checksPassed ? 'PASS' : 'CHECK_FAILED';
      checkedArtifacts = checked.checkedArtifacts;
    } catch {
      // Per-bundle filesystem errors may contain private local paths. Keep the report portable.
      status = 'INVALID';
    }
    counts[status]++;
    return {bundle,runId:pin.runId,taskId:pin.taskId,evaluatedCommit:pin.evaluatedCommit,status,checkedArtifacts};
  });
  const status: Status = counts.INVALID ? 'INVALID' : counts.CHECK_FAILED ? 'CHECK_FAILED' : 'PASS';
  return {status,manifestSha256,counts,bundles,productClaim:'NOT_VERIFIED' as const};
}

const usage = 'Usage: node apps/cli/src/review-offline-batch.ts --root DIR --manifest FILE --manifest-sha256 SHA';
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') console.log(usage);
  else try {
    const {values,tokens} = parseArgs({args,tokens:true,strict:true,allowPositionals:false,
      options:{root:{type:'string'},manifest:{type:'string'},'manifest-sha256':{type:'string'}}});
    if (tokens.length !== 3 || !values.root?.trim() || !values.manifest?.trim() ||
        !values['manifest-sha256'] || !digest.test(values['manifest-sha256'])) throw Error(usage);
    const result = reviewOfflineBatch(values.root,values.manifest,values['manifest-sha256']);
    console.log(JSON.stringify(result));
    process.exitCode = result.status === 'INVALID' ? 1 : result.status === 'CHECK_FAILED' ? 2 : 0;
  } catch {
    console.error(JSON.stringify({status:'INVALID',productClaim:'NOT_VERIFIED',error:'Invalid batch arguments, manifest or directory'}));
    process.exitCode = 1;
  }
}
