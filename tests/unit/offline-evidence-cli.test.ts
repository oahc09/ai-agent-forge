import {spawnSync} from 'node:child_process';
import {mkdtempSync, readdirSync, realpathSync, readFileSync, rmSync, writeFileSync, symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {createReport, sha256, writeReportExclusive} from '../../packages/observability/src/index.ts';
import {parseReviewArgs, reviewBundle} from '../../apps/cli/src/review-offline-evidence.ts';

const cleanup: string[] = [];
afterEach(()=>{for(const dir of cleanup.splice(0))rmSync(dir,{recursive:true,force:true});});
function makeBundle(passed=true) {
  const dir=mkdtempSync(join(realpathSync(tmpdir()),'forge-readback-'));cleanup.push(dir);
  const environment=Buffer.from('{"platform":"fixture"}\n'), log=Buffer.from('fixture log\n');
  writeFileSync(join(dir,'environment.json'),environment);
  writeFileSync(join(dir,'checks.log'),log);
  const report=createReport({runId:'fixed-run', taskId:'DOC-01', evaluatedCommit:'a'.repeat(40),
    benchmarkVersion:'T0-v1', environmentDigest:sha256(environment),
    checks:[{name:'typecheck',passed,evidencePath:'checks.log'}],
    artifactHashes:{'environment.json':sha256(environment),'checks.log':sha256(log)}});
  writeReportExclusive(join(dir,'report.json'),report);
  const pin={reportSha256:sha256(readFileSync(join(dir,'report.json'))),evaluatedCommit:report.evaluatedCommit,
    runId:report.runId,taskId:report.taskId};
  const args=['--bundle',dir,'--report-sha256',pin.reportSha256,'--run-id',pin.runId,'--task-id',pin.taskId,'--commit',pin.evaluatedCommit];
  return {dir,pin,args};
}
function invoke(args: string[]) {
  return spawnSync(process.execPath,['apps/cli/src/review-offline-evidence.ts',...args],{encoding:'utf8'});
}
describe('offline reviewer entrypoint',()=>{
  it('checks the original files without changing the bundle',()=>{
    const {dir,pin,args}=makeBundle();
    const before=readdirSync(dir).map(file=>[file,sha256(readFileSync(join(dir,file)))]);
    const r=invoke(args);
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({integrityVerified:true,checksPassed:true,checkedArtifacts:2,productClaim:'NOT_VERIFIED'});
    expect(reviewBundle(dir,pin).checksPassed).toBe(true);
    expect(readdirSync(dir).map(file=>[file,sha256(readFileSync(join(dir,file)))])).toEqual(before);
  });
  it('reports an intact failed check separately from invalid evidence',()=>{
    const {dir,args}=makeBundle(false);
    const failed=invoke(args);
    expect(failed.status).toBe(2);
    expect(JSON.parse(failed.stdout)).toMatchObject({integrityVerified:true,checksPassed:false});
    writeFileSync(join(dir,'checks.log'),'changed');
    const damaged=invoke(args);
    expect(damaged.status).toBe(1);
    expect(JSON.parse(damaged.stderr)).toMatchObject({integrityVerified:false,productClaim:'NOT_VERIFIED'});
  });
  it('requires separately supplied identity and rejects duplicate arguments',()=>{
    const {dir,pin,args}=makeBundle();
    expect(()=>reviewBundle(dir,{...pin,runId:'other'})).toThrow(/identity/);
    expect(()=>parseReviewArgs([...args,'--run-id','other'])).toThrow(/Usage/);
    expect(()=>parseReviewArgs(args.slice(0,-2))).toThrow(/Usage/);
  });
  it('rejects unexpected artifacts and oversized inputs',()=>{
    const {dir,pin}=makeBundle();
    writeFileSync(join(dir,'extra.log'),'unlisted');
    expect(()=>reviewBundle(dir,pin)).toThrow(/inventory/);
    rmSync(join(dir,'extra.log'));
    writeFileSync(join(dir,'checks.log'),Buffer.alloc(8*1024*1024+1));
    expect(()=>reviewBundle(dir,pin)).toThrow(/byte limit/);
  });
  it.skipIf(process.platform==='win32')('rejects a linked evidence entry without following it',()=>{
    const {dir,pin}=makeBundle();
    rmSync(join(dir,'checks.log'));
    symlinkSync('environment.json',join(dir,'checks.log'));
    expect(()=>reviewBundle(dir,pin)).toThrow(/flat regular files/);
  });
});
