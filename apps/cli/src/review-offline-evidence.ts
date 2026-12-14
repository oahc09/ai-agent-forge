#!/usr/bin/env node
import {constants, closeSync, fstatSync, lstatSync, openSync, readSync, readdirSync, realpathSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {sha256, verifyOfflineEvidence, type OfflineEvidencePin} from '../../../packages/observability/src/index.ts';

const MiB = 1024 * 1024;
const maxArtifacts = 128;
const flatName = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export function readBoundedFile(path: string, limit: number) {
  const before = lstatSync(path, {bigint:true});
  if (!before.isFile() || before.nlink !== 1n) throw Error('Evidence must be a regular file with exactly one hard link');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd, {bigint:true});
    if (!opened.isFile() || opened.nlink !== 1n || opened.dev !== before.dev || opened.ino !== before.ino ||
        opened.size > BigInt(limit)) throw Error('Evidence is not a stable regular file within the byte limit');
    const bytes = Buffer.alloc(Number(opened.size) + 1);
    let used = 0;
    while (used < bytes.length) {
      const n = readSync(fd, bytes, used, bytes.length - used, null);
      if (!n) break;
      used += n;
    }
    const after = fstatSync(fd, {bigint:true});
    if (BigInt(used) !== opened.size || after.size !== opened.size ||
        after.mtimeNs !== opened.mtimeNs || after.ctimeNs !== opened.ctimeNs) throw Error('Evidence changed while reading');
    return bytes.subarray(0, used);
  } finally {
    closeSync(fd);
  }
}

export function reviewBundle(directory: string, expected: OfflineEvidencePin) {
  const root = resolve(directory);
  if (!lstatSync(root).isDirectory() || realpathSync(root) !== root) throw Error('Use a real bundle directory without path aliases');
  const report = readBoundedFile(join(root, 'report.json'), MiB);
  if (sha256(report) !== expected.reportSha256) throw Error('Offline evidence report digest mismatch');
  const entries = readdirSync(root, {withFileTypes:true});
  if (entries.length > maxArtifacts + 1) throw Error('Offline evidence exceeds file count limit');
  const artifacts = new Map<string, Buffer>();
  let budget = 32 * MiB;
  for (const entry of entries) {
    if (entry.name === 'report.json') continue;
    if (!entry.isFile() || !flatName.test(entry.name)) throw Error('Bundle must contain flat regular files only');
    const bytes = readBoundedFile(join(root, entry.name), Math.min(8 * MiB, budget));
    budget -= bytes.length;
    artifacts.set(entry.name, bytes);
  }
  return verifyOfflineEvidence(report, artifacts, expected);
}

const usage = 'Usage: node apps/cli/src/review-offline-evidence.ts --bundle DIR --report-sha256 SHA --run-id ID --task-id ID --commit FULL_SHA';
export function parseReviewArgs(args: string[]): {bundle: string; pin: OfflineEvidencePin} {
  const {values,tokens} = parseArgs({args, tokens:true, strict:true, allowPositionals:false,
    options:{bundle:{type:'string'}, 'report-sha256':{type:'string'}, 'run-id':{type:'string'},
      'task-id':{type:'string'}, commit:{type:'string'}}});
  const bundle = values.bundle, reportSha256 = values['report-sha256'], evaluatedCommit = values.commit;
  const runId = values['run-id'], taskId = values['task-id'];
  if (tokens.length !== 5 || new Set(tokens.map(t=>t.kind==='option'?t.name:t.kind)).size !== 5 ||
      !bundle?.trim() || !reportSha256 || !/^[a-f0-9]{64}$/.test(reportSha256) ||
      !evaluatedCommit || !/^[a-f0-9]{40}$/.test(evaluatedCommit) || !runId?.trim() || !taskId?.trim()) {
    throw Error(usage);
  }
  return {bundle,pin:{reportSha256,evaluatedCommit,runId,taskId}};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') console.log(usage);
  else try {
    const {bundle,pin} = parseReviewArgs(args);
    const result = reviewBundle(bundle,pin);
    console.log(JSON.stringify(result));
    if (!result.checksPassed) process.exitCode = 2;
  } catch (error) {
    // Filesystem exceptions can include local paths. Never put them in reviewer output.
    const e = error as NodeJS.ErrnoException;
    console.error(JSON.stringify({integrityVerified:false, productClaim:'NOT_VERIFIED',
      error:e?.code ? 'Unable to read evidence or invalid arguments' : ((e instanceof Error && !(e instanceof SyntaxError)) ? e.message : 'Invalid offline evidence')}));
    process.exitCode = 1;
  }
}
