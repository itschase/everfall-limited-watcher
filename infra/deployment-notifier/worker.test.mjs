import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { makeNotice } from './worker.mjs';

const event = (status = 'succeeded') => ({
  type: `cf.workersBuilds.worker.build.${status}`,
  source: { type: 'workersBuilds.worker', workerName: 'everfall-limited-watcher' },
  payload: { buildUuid: 'fixture-build', buildTriggerMetadata: { branch: 'master', commitHash: 'abcdef1234567', author: 'private@example.test' } },
  metadata: { accountId: '24ba6c6588b024862dbc2a592f545037', eventTimestamp: '2026-11-29T17:00:00Z' },
});

test('accepts four build statuses, suppresses mentions and omits private metadata', () => {
  for (const status of ['started', 'succeeded', 'failed', 'canceled']) {
    const notice = makeNotice(event(status));
    assert.match(notice.embeds[0].title, new RegExp(status));
    assert.deepEqual(notice.allowed_mentions, { parse: [] });
    assert.ok(!JSON.stringify(notice).includes('private@example.test'));
  }
  const synthetic = event();
  synthetic.payload.notifierVerification = 'synthetic';
  assert.match(makeNotice(synthetic).embeds[0].title, /^Test only/);
});

test('rejects unrelated workers, accounts, unknown event kinds and missing build IDs', () => {
  const otherWorker = event(); otherWorker.source.workerName = 'emotedepot';
  const otherAccount = event(); otherAccount.metadata.accountId = 'other';
  const missingId = event(); delete missingId.payload.buildUuid;
  for (const value of [null, {}, otherWorker, otherAccount, missingId, event('toString')]) {
    assert.equal(makeNotice(value), undefined);
  }
});

test('queue handles delivery, rate limiting, permanent rejection and secret-safe errors', async () => {
  const originalFetch = globalThis.fetch;
  const originalLogs = [console.log, console.warn, console.error];
  const logs = [];
  console.log = console.warn = console.error = (...args) => logs.push(args.join(' '));
  const secret = 'https://discord.com/api/webhooks/123456/fixture-secret';
  try {
    for (const [status, action] of [[200, 'ack'], [429, 'retry'], [503, 'retry'], [401, 'ack'], ['throw', 'retry']]) {
      const calls = [];
      globalThis.fetch = async (url, options) => {
        assert.equal(url, secret + '?wait=true');
        assert.equal(options.redirect, 'manual');
        assert.deepEqual(JSON.parse(options.body).allowed_mentions, { parse: [] });
        if (status === 'throw') throw new Error(secret);
        return new Response(status === 200 ? '{"id":"fixture-receipt"}' : '', { status, headers: { 'retry-after': '1000' } });
      };
      await worker.queue({ messages: [{ body: event(), ack: () => calls.push('ack'), retry: (options) => { calls.push('retry'); assert.ok(options.delaySeconds <= 300); } }] }, { DEPLOY_DISCORD_WEBHOOK: secret });
      assert.deepEqual(calls, [action]);
    }
    let fetched = false;
    globalThis.fetch = async () => { fetched = true; throw new Error('must not fetch'); };
    const calls = [];
    await worker.queue({ messages: [{ body: event(), ack: () => calls.push('ack'), retry: () => calls.push('retry') }] }, { DEPLOY_DISCORD_WEBHOOK: 'https://example.test/api/webhooks/123/secret' });
    assert.equal(fetched, false);
    assert.deepEqual(calls, ['retry']);
    assert.ok(!logs.join('\n').includes('fixture-secret'));
  } finally {
    globalThis.fetch = originalFetch;
    [console.log, console.warn, console.error] = originalLogs;
  }
});
