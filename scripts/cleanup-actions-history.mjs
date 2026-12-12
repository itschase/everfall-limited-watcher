import { pathToFileURL } from 'node:url';

const REPO = 'itschase/ef-limited';
const REPO_ID = 1460423476;
const REF = 'refs/heads/master';
const WORKFLOW_PATH = '.github/workflows/deploy.yml';
const DAY = 24 * 60 * 60 * 1000;
const KEEP_DAYS = 30;
const MAX_INSPECTIONS = 8;
const MAX_DELETIONS = 5;
const RETAIN_WORDS = /investigat|incident|forensic|retain|preserve|(?:^|[\s:_-])(?:hold|keep)(?:$|[\s:_-])/i;
const outcomes = new Set(['success', 'failure']);
const ciJobs = new Map([
  ['verify', new Set([
    'Set up job', 'Run actions/checkout@v6', 'Set up Node.js', 'Install dependencies',
    'Verify store package parsing offline', 'Test the Windows Discord relay offline', 'Typecheck',
    'Test storage, presentation, and Discord synchronization', 'Build Frontend & Worker',
    'Verify Worker and bundled WebP decoder', 'Post Set up Node.js', 'Post Run actions/checkout@v6', 'Complete job',
  ])],
  ['Verify Cloudflare Bun install and build', new Set([
    'Set up job', 'Run actions/checkout@v6', 'Set up Node.js', 'Set up Cloudflare-compatible Bun',
    'Install from frozen Bun lockfile', 'Ensure installation preserves committed manifests and lockfiles',
    'Build with Bun', 'Verify Worker and bundled WebP decoder', 'Post Set up Node.js',
    'Post Run actions/checkout@v6', 'Complete job',
  ])],
]);
const integer = value => Number.isSafeInteger(value) && value > 0;
const count = value => Number.isSafeInteger(value) && value >= 0;

export function launchPolicy(env) {
  if (env.GITHUB_REPOSITORY !== REPO || env.GITHUB_REF !== REF) throw new Error('Unexpected repository or ref; cleanup denied.');
  if (env.GITHUB_EVENT_NAME === 'schedule') return { dryRun: false };
  if (env.GITHUB_EVENT_NAME === 'workflow_dispatch') return { dryRun: env.CLEANUP_DRY_RUN !== 'false' };
  throw new Error('Unexpected event; cleanup denied.');
}

export function latestActivity(run) {
  const values = [run?.created_at, run?.run_started_at, run?.updated_at];
  if (!values.every(v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v))) return NaN;
  const times = values.map(Date.parse);
  if (!times.every(Number.isFinite) || times[1] < times[0] || times[2] < times[1]) return NaN;
  return times[2];
}

export async function allPages(get, path, arrayKey, { size = 100, maxPages = 12 } = {}) {
  const result = [], seen = new Set();
  let total;
  for (let page = 1; page <= maxPages; page++) {
    const raw = await get(path + (path.includes('?') ? '&' : '?') + new URLSearchParams({ per_page: size, page }));
    const batch = raw?.[arrayKey];
    if (!count(raw?.total_count) || !Array.isArray(batch) || raw.total_count > size * maxPages ||
        (total !== undefined && raw.total_count !== total)) throw new Error('Could not establish a complete paginated inventory.');
    total = raw.total_count;
    if (batch.length !== Math.min(size, total - result.length)) throw new Error('Inventory changed while paging.');
    for (const row of batch) {
      if (!integer(row?.id) || seen.has(row.id)) throw new Error('Inventory contained an invalid or duplicate ID.');
      seen.add(row.id);
      result.push(row);
    }
    if (result.length === total) return result;
  }
  throw new Error('Inventory exceeded the page limit.');
}

const fingerprint = run => [
  run.id, run.workflow_id, run.path, run.event, run.status, run.conclusion, run.run_attempt,
  run.created_at, run.run_started_at, run.updated_at, run.head_sha, run.display_title,
  JSON.stringify(run.pull_requests?.map?.(pr => pr.number)),
].join('\u001f');

export function makePlan(runs, workflowId, now) {
  const keepers = new Map();
  if (!Number.isFinite(now) || !integer(workflowId)) throw new Error('Invalid policy context.');
  const cutoff = now - KEEP_DAYS * DAY;
  for (const run of runs) {
    if (!integer(run?.id) || run.workflow_id !== workflowId || run.path !== WORKFLOW_PATH) throw new Error('Unexpected workflow run in inventory.');
    if (run.status !== 'completed' || !outcomes.has(run.conclusion)) continue;
    const time = latestActivity(run);
    if (!Number.isFinite(time) || time > now || !integer(run.run_attempt)) throw new Error('Latest successful and failed runs cannot be determined safely.');
    const selected = keepers.get(run.conclusion);
    if (!selected || time > latestActivity(selected) || (time === latestActivity(selected) && run.id > selected.id)) keepers.set(run.conclusion, run);
  }
  const retained = new Set([...keepers.values()].map(run => run.id));
  const candidates = runs.filter(run =>
    run.event === 'pull_request' && run.status === 'completed' && outcomes.has(run.conclusion) &&
    typeof run.display_title === 'string' && !RETAIN_WORDS.test(run.display_title) &&
    typeof run.head_sha === 'string' && /^[a-f0-9]{40}$/.test(run.head_sha) &&
    Array.isArray(run.pull_requests) && run.pull_requests.length > 0 && run.pull_requests.every(pr => integer(pr?.number)) &&
    latestActivity(run) < cutoff && !retained.has(run.id));
  candidates.sort((a, b) => latestActivity(a) - latestActivity(b) || a.id - b.id);
  return { keepers: [...keepers.values()], candidates };
}

function isOnlyCi(jobs, attempt) {
  if (!jobs.length) return false;
  const seenAttempts = new Set();
  for (const job of jobs) {
    if (job.status !== 'completed' || !integer(job.run_attempt) || job.run_attempt > attempt || !Array.isArray(job.steps)) return false;
    // The recorded staging job may exist on PRs only as the inert, skipped job. It must have run no steps.
    if (job.name === 'deploy_staging' && job.conclusion === 'skipped' && job.steps.length === 0) continue;
    const allowed = ciJobs.get(job.name);
    if (!allowed || !job.steps.length || job.steps.some(step => !allowed.has(step?.name))) return false;
    seenAttempts.add(job.run_attempt);
  }
  // Require visible CI jobs for every attempt, not only the final one.
  return seenAttempts.size === attempt;
}

const runPath = id => '/actions/runs/' + id;

async function hasNoArtifacts(get, id) {
  const result = await get(runPath(id) + '/artifacts?per_page=1');
  return result?.total_count === 0 && Array.isArray(result.artifacts) && result.artifacts.length === 0;
}

async function clearOfInvestigations(publicGet, run) {
  const pullNumbers = [...new Set(run.pull_requests.map(pr => pr.number))];
  if (!pullNumbers.length || pullNumbers.length > 4) return false;
  for (const number of pullNumbers) {
    const pr = await publicGet('/pulls/' + number);
    if (pr?.number !== number || pr.state !== 'closed' || pr.base?.repo?.id !== REPO_ID ||
        !Array.isArray(pr.labels) || pr.labels.some(label => typeof label?.name !== 'string' || RETAIN_WORDS.test(label.name))) return false;
  }
  const link = 'https://github.com/' + REPO + runPath(run.id);
  const query = 'repo:' + REPO + ' is:open in:title,body,comments "' + link + '"';
  const search = await publicGet('/search/issues?' + new URLSearchParams({ q: query, per_page: '1' }), true);
  return search?.incomplete_results === false && search.total_count === 0 &&
    Array.isArray(search.items) && search.items.length === 0;
}

export async function cleanup({ get, publicGet, remove, dryRun, now = Date.now() }) {
  const workflow = await get('/actions/workflows/deploy.yml');
  if (workflow?.path !== WORKFLOW_PATH || !integer(workflow.id) || workflow.state !== 'active') throw new Error('Allowlisted workflow unavailable.');
  const runs = await allPages(get, '/actions/workflows/' + workflow.id + '/runs', 'workflow_runs');
  const { keepers, candidates } = makePlan(runs, workflow.id, now);
  const summary = { dryRun, inventory: runs.length, keeperIds: keepers.map(run => run.id), eligibleBeforeChecks: candidates.length,
    inspected: 0, retained: [], wouldDelete: [], deleted: [] };
  for (const run of candidates.slice(0, MAX_INSPECTIONS)) {
    if (summary.wouldDelete.length + summary.deleted.length >= MAX_DELETIONS) break;
    summary.inspected++;
    try {
      if (!await hasNoArtifacts(get, run.id)) {summary.retained.push({ id:run.id, why:'artifacts or uncertain artifact count' }); continue;}
      const jobs = await allPages(get, runPath(run.id) + '/jobs?filter=all', 'jobs', { maxPages: 4 });
      if (!isOnlyCi(jobs, run.run_attempt)) {summary.retained.push({ id:run.id, why:'jobs not confirmed as CI-only' }); continue;}
      if (!await clearOfInvestigations(publicGet, run)) {summary.retained.push({ id:run.id, why:'open or unclear investigation/PR' }); continue;}

      // A saved keeper changing conclusion/attempt could make a candidate the new latest of its outcome.
      for (const keeper of keepers) {
        if (fingerprint(await get(runPath(keeper.id))) !== fingerprint(keeper))
          throw new Error('Protected run changed during review.');
      }
      if (!await hasNoArtifacts(get, run.id)) {summary.retained.push({ id:run.id, why:'artifact state changed' }); continue;}
      const current = await get(runPath(run.id));
      if (fingerprint(current) !== fingerprint(run)) {summary.retained.push({ id:run.id, why:'run changed during review' }); continue;}
    } catch {
      summary.retained.push({ id:run.id, why:'preflight evidence unavailable or changed' });
      continue;
    }
    if (dryRun) summary.wouldDelete.push(run.id);
    else {
      // The API offers no atomic run-attempt compare-and-delete; recheck the exact run immediately before DELETE.
      await remove(runPath(run.id));
      summary.deleted.push(run.id);
    }
  }
  return summary;
}

function api(token) {
  const base = 'https://api.github.com';
  const endpoint = '/repos/' + REPO;
  return async (method, path, useToken = true, globalPath = false) => {
    const res = await fetch(base + (globalPath ? '' : endpoint) + path, {
      method, redirect:'error', signal:AbortSignal.timeout(15_000),
      headers:{ Accept:'application/vnd.github+json', 'X-GitHub-Api-Version':'2026-03-10',
        ...(useToken ? { Authorization:'Bearer ' + token } : {}) },
    });
    if (method === 'DELETE' && res.status === 204) return;
    if (method !== 'GET' || res.status !== 200) throw new Error('GitHub ' + method + ' returned HTTP ' + res.status);
    return res.json();
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { dryRun } = launchPolicy(process.env);
    if (!process.env.GITHUB_TOKEN) throw new Error('Workflow token is missing.');
    const call = api(process.env.GITHUB_TOKEN);
    const result = await cleanup({
      get: path => call('GET', path),
      // Public repo checks use no authenticated issues or pull-request permissions.
      publicGet: (path, globalPath) => call('GET', path, false, globalPath),
      remove: path => call('DELETE', path),
      dryRun,
    });
    console.log(JSON.stringify(result, null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
