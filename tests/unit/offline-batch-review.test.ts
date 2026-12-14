import {spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {createReport,sha256} from '../../packages/observability/src/index.ts';
import {parsePinnedBatch} from '../../apps/cli/src/review-offline-batch.ts';

const encode = (value: unknown) => Buffer.from(JSON.stringify(value,null,2)+'\n');
const evaluatedCommit = 'a'.repeat(40);
function fixture(scope: (x: {
  add: (bundle:string, checkPassed:boolean) => void;
  manifest: () => Buffer;
  invoke: (bytes?: Buffer, digest?: string) => ReturnType<typeof run>;
  root: string;
}) => void) {
  const tmp=mkdtempSync(join(realpathSync(tmpdir()),'forge-review-batch-'));
  const root=join(tmp,'bundles'); mkdirSync(root);
  const rows: {bundle:string;reportSha256:string;evaluatedCommit:string;runId:string;taskId:string}[] = [];
  function add(bundle:string,checkPassed:boolean) {
    const folder=join(root,bundle);mkdirSync(folder);
    const report=createReport({runId:'fixed-run',taskId:bundle,evaluatedCommit,benchmarkVersion:'T0-v1',
      environmentDigest:sha256('{}'),
      checks:[{name:'fixture',passed:checkPassed,evidencePath:'check.log'}],
      artifactHashes:{'environment.json':sha256('{}'),'check.log':sha256('original')}});
    const bytes=encode(report);writeFileSync(join(folder,'report.json'),bytes);
    writeFileSync(join(folder,'environment.json'),'{}');writeFileSync(join(folder,'check.log'),'original');
    rows.push({bundle,reportSha256:sha256(bytes),evaluatedCommit,runId:report.runId,taskId:report.taskId});
  }
  const manifest=()=>encode({schemaVersion:1,bundles:rows});
  function invoke(bytes: Buffer=manifest(),digest=sha256(bytes)) {
    const path=join(tmp,'manifest.json');writeFileSync(path,bytes);
    return run(root,path,digest);
  }
  try {scope({add,manifest,invoke,root});} finally {rmSync(tmp,{recursive:true,force:true});}
}
function run(root:string, manifest:string, manifestSha256:string) {
  return spawnSync(process.execPath,['apps/cli/src/review-offline-batch.ts','--root',root,'--manifest',manifest,
    '--manifest-sha256',manifestSha256],{encoding:'utf8'});
}
describe('pinned offline batch reviewer',()=>{
  it('separates an intact failure from invalid evidence and keeps reviewing',()=>fixture(({add,invoke,root})=>{
    add('A1',true);add('B2',false);add('C3',true);
    const a=invoke();expect(a.status).toBe(2);
    expect(JSON.parse(a.stdout)).toMatchObject({status:'CHECK_FAILED',counts:{PASS:2,CHECK_FAILED:1,INVALID:0},productClaim:'NOT_VERIFIED'});
    writeFileSync(join(root,'A1','check.log'),'tampered');
    const b=invoke();expect(b.status).toBe(1);
    expect(JSON.parse(b.stdout)).toMatchObject({status:'INVALID',counts:{PASS:1,CHECK_FAILED:1,INVALID:1},
      bundles:[{bundle:'A1',status:'INVALID'},{bundle:'B2',status:'CHECK_FAILED'},{bundle:'C3',status:'PASS'}]});
  }));
  it('requires independent manifest pin, not a changed manifest',()=>fixture(({add,manifest,invoke})=>{
    add('A1',true);const original=manifest();
    expect(invoke().status).toBe(0);
    const changed=Buffer.concat([original,Buffer.from(' ')]);
    const invalid=invoke(changed,sha256(original));expect(invalid.status).toBe(1);
    expect(invalid.stdout).toBe('');
    expect(JSON.parse(invalid.stderr)).toMatchObject({status:'INVALID',productClaim:'NOT_VERIFIED'});
  }));
  it('rejects path aliases, case collisions and reused identities',()=>fixture(({add,manifest})=>{
    add('A1',true);const doc=JSON.parse(manifest().toString());
    const valid=doc.bundles[0];
    for(const rows of [[{...valid,bundle:'../A1'}],[valid,{...valid,bundle:'a1',taskId:'other'}],
      [valid,{...valid,bundle:'other'}],Array(33).fill(valid)]) {
      const bad=encode({...doc,bundles:rows});
      expect(()=>parsePinnedBatch(bad,sha256(bad))).toThrow();
    }
  }));
});
