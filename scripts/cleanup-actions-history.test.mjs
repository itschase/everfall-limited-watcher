import test from 'node:test';
import assert from 'node:assert/strict';
import { allPages, cleanup, launchPolicy, latestActivity, makePlan } from './cleanup-actions-history.mjs';

const repo = 'itschase/ef-limited';
const ref = 'refs/heads/master';
const path = '.github/workflows/deploy.yml';
const now = Date.parse('2026-12-12T04:19:37Z');
const day = 86_400_000;
const at = ago => new Date(now - ago * day).toISOString();
const workflow = { id:81, path, state:'active' };
const row = (id, age, overrides={}) => ({
  id,workflow_id:workflow.id,path,event:'pull_request',status:'completed',conclusion:'success',
  run_attempt:1,created_at:at(age+2),run_started_at:at(age+1),updated_at:at(age),
  head_sha:'e'.repeat(40),display_title:'Build and verify',pull_requests:[{number:id}],
  ...overrides,
});
const liveJobs = [
  {id:1001,name:'verify',status:'completed',conclusion:'success',run_attempt:1,steps:[{name:'Typecheck'}]},
  {id:1002,name:'Verify Cloudflare Bun install and build',status:'completed',conclusion:'success',run_attempt:1,steps:[{name:'Build with Bun'}]},
  {id:1003,name:'deploy_staging',status:'completed',conclusion:'skipped',run_attempt:1,steps:[]},
];
const fixture = (runs, { artifacts={},jobs={},changes={},prs={},investigations={},failedPublic=false }={}) => {
  const deletions=[], artifactsCalls=new Map(), getCalls=[], publicCalls=[];
  return {
    deletions, getCalls, publicCalls,
    get:async route=>{
      getCalls.push(route);
      const u = new URL(route,'https://example.test');
      if(u.pathname==='/actions/workflows/deploy.yml')return workflow;
      if(u.pathname==='/actions/workflows/81/runs') {
        const per=Number(u.searchParams.get('per_page')), n=Number(u.searchParams.get('page'));
        return {total_count:runs.length,workflow_runs:runs.slice((n-1)*per,n*per)};
      }
      const m=u.pathname.match(/^\/actions\/runs\/(\d+)(?:\/(artifacts|jobs))?$/);
      if (!m) assert.fail(route);
      const id=Number(m[1]), run=runs.find(r=>r.id===id);
      if(m[2]==='artifacts'){
        const n=(artifactsCalls.get(id)??0)+1;
        artifactsCalls.set(id,n);
        return typeof artifacts[id]==='function' ? artifacts[id](n) : artifacts[id]??{total_count:0,artifacts:[]};
      }
      if(m[2]==='jobs'){
        assert.equal(u.searchParams.get('filter'),'all');
        const items=jobs[id]??liveJobs;
        return {total_count:items.length,jobs:items};
      }
      return changes[id]??run;
    },
    publicGet:async (route, globalPath)=>{
      publicCalls.push(route);
      if(failedPublic)throw Error('rate limited');
      const u=new URL(route,'https://example.test');
      if(globalPath){
        assert.equal(u.pathname,'/search/issues');
        const query=u.searchParams.get('q');
        assert.match(query,/^repo:itschase\/ef-limited is:open in:title,body,comments "/);
        const id=Number(query.match(/runs\/(\d+)"$/)?.[1]);
        return investigations[id]??{incomplete_results:false,total_count:0,items:[]};
      }
      const id=Number(u.pathname.match(/^\/pulls\/(\d+)$/)?.[1]);
      return prs[id]??{number:id,state:'closed',base:{repo:{id:1460423476}},labels:[]};
    },
    remove:async route=>{assert.equal(getCalls.at(-1),route);deletions.push(route);},
  };
};

test('dispatch defaults to dry run and only the fixed repository and default branch may run it',()=>{
  const base={GITHUB_REPOSITORY:repo,GITHUB_REF:ref};
  assert.deepEqual(launchPolicy({...base,GITHUB_EVENT_NAME:'workflow_dispatch'}),{dryRun:true});
  assert.deepEqual(launchPolicy({...base,GITHUB_EVENT_NAME:'workflow_dispatch',CLEANUP_DRY_RUN:'false'}),{dryRun:false});
  assert.deepEqual(launchPolicy({...base,GITHUB_EVENT_NAME:'schedule'}),{dryRun:false});
  for(const env of [{...base,GITHUB_REPOSITORY:'different/ef-limited',GITHUB_EVENT_NAME:'schedule'},
    {...base,GITHUB_REF:'refs/heads/pr',GITHUB_EVENT_NAME:'schedule'},{...base,GITHUB_EVENT_NAME:'pull_request'}])
    assert.throws(()=>launchPolicy(env),/denied/);
});
test('pagination walks every page, refuses duplicates, partial counts, and oversized inventories',async ()=>{
  const calls=[];
  const good=async route=>{
    const p=Number(new URL('https://example.test'+route).searchParams.get('page'));
    calls.push(p);
    return {total_count:5,jobs:[1,2,3,4,5].slice((p-1)*2,p*2).map(id=>({id}))};
  };
  assert.deepEqual((await allPages(good,'/jobs?filter=all','jobs',{size:2,maxPages:3})).map(r=>r.id),[1,2,3,4,5]);
  assert.deepEqual(calls,[1,2,3]);
  await assert.rejects(allPages(good,'/jobs','jobs',{size:2,maxPages:2}),/complete paginated/);
  await assert.rejects(allPages(async()=>({total_count:3,jobs:[{id:1},{id:2}]}),'/jobs','jobs',{size:2,maxPages:3}));
  await assert.rejects(allPages(async()=>({total_count:2,jobs:[{id:1},{id:1}]}),'/jobs','jobs',{size:2,maxPages:3}),/duplicate/);
});
test('retention uses latest attempt completion, excludes other triggers, and compares global outcomes',()=>{
  const recentRerun=row(8,29.9,{run_attempt:2,created_at:at(90),run_started_at:at(30)});
  assert.equal(latestActivity(recentRerun),now-29.9*day);
  const globalSuccess=row(3,4,{event:'push'}), globalFailure=row(4,10,{event:'workflow_dispatch',conclusion:'failure'});
  const plan=makePlan([
    row(1,40),row(2,42,{conclusion:'failure'}),globalSuccess,globalFailure,row(5,30),row(6,35,{event:'schedule'}),
    row(7,39,{status:'in_progress'}),recentRerun,row(9,50,{pull_requests:[]}),
    row(10,55,{display_title:'[keep] Investigation'}),row(11,51,{event:'push'}),
  ],workflow.id,now);
  assert.deepEqual(plan.keepers.map(r=>r.id),[3,4]);
  assert.deepEqual(plan.candidates.map(r=>r.id),[2,1]);
  assert.throws(()=>makePlan([row(1,40,{updated_at:null})],workflow.id,now),/cannot be determined safely/);
});
test('dry run and deletion are both capped, leave newer keepers, and recheck candidate right before DELETE',async ()=>{
  const runs=[row(1,1,{event:'push'}),row(2,1,{conclusion:'failure',event:'workflow_dispatch'}),
    ...Array.from({length:12},(_v,i)=>row(i+3,50-i))];
  const dry=fixture(runs), projected=await cleanup({...dry,dryRun:true,now});
  assert.deepEqual(projected.wouldDelete,[3,4,5,6,7]);
  assert.deepEqual(dry.deletions,[]);
  const real=fixture(runs), result=await cleanup({...real,dryRun:false,now});
  assert.deepEqual(result.keeperIds,[1,2]);
  assert.deepEqual(result.deleted,[3,4,5,6,7]);
  assert.deepEqual(real.deletions,result.deleted.map(id=>'/actions/runs/'+id));
  const blocked=fixture(runs,{failedPublic:true});
  assert.equal((await cleanup({...blocked,dryRun:false,now})).inspected,8);
  assert.deepEqual(blocked.deletions,[]);
});
test('keeps artifacts, incomplete evidence, deployment jobs, open investigations and a rerun during preflight',async ()=>{
  const runs=[row(1,1,{event:'push'}),...Array.from({length:8},(_v,i)=>row(i+2,60-i))];
  const f=fixture(runs,{
    artifacts:{2:{total_count:1,artifacts:[{id:42}]},3:{artifacts:[]},7:n=>({total_count:n-1,artifacts:n===1?[]:[{id:99}]})},
    jobs:{4:[...liveJobs,{id:3004,name:'deploy_staging',status:'completed',conclusion:'success',run_attempt:1,steps:[{name:'Deploy Staging Worker'}]}]},
    prs:{5:{number:5,state:'open',base:{repo:{id:1460423476}},labels:[]}},
    investigations:{6:{incomplete_results:false,total_count:1,items:[{id:6}]}},
    changes:{8:row(8,0,{run_attempt:2,created_at:at(62)})},
  });
  const result=await cleanup({...f,dryRun:false,now});
  assert.deepEqual(result.deleted,[9]);
  assert.deepEqual(result.retained.map(item=>item.id),[2,3,4,5,6,7,8]);
});
test('keeps incomplete job histories and candidates whose globally protected run changes',async ()=>{
  const runs=[row(1,1,{event:'push'}),row(2,45,{run_attempt:2}),row(3,44)];
  const f=fixture(runs,{changes:{1:row(1,0,{event:'push',run_attempt:2,created_at:at(3)})}});
  const result=await cleanup({...f,dryRun:false,now});
  assert.deepEqual(result.retained,[
    {id:2,why:'jobs not confirmed as CI-only'},{id:3,why:'preflight evidence unavailable or changed'},
  ]);
  assert.deepEqual(f.deletions,[]);
});
