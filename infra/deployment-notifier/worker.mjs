const workerName = 'everfall-limited-watcher';
const accountId = '24ba6c6588b024862dbc2a592f545037';
const historyUrl = `https://dash.cloudflare.com/${accountId}/workers/services/view/${workerName}/production/deployments`;
const kinds = {
  'cf.workersBuilds.worker.build.started': { title: 'Cloudflare build started', color: 0xfee75c },
  'cf.workersBuilds.worker.build.succeeded': { title: 'Cloudflare build succeeded', color: 0x57f287 },
  'cf.workersBuilds.worker.build.failed': { title: 'Cloudflare build failed', color: 0xed4245 },
  'cf.workersBuilds.worker.build.canceled': { title: 'Cloudflare build canceled', color: 0x95a5a6 },
};
const clean = (value, max) => typeof value === 'string'
  ? value.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, max) : '';

export function makeNotice(event) {
  if (!event || !Object.hasOwn(kinds, event.type) ||
      event.source?.type !== 'workersBuilds.worker' || event.source.workerName !== workerName ||
      event.metadata?.accountId !== accountId) return;
  const payload = event.payload ?? {};
  const meta = payload.buildTriggerMetadata ?? {};
  const buildId = clean(payload.buildUuid, 70);
  if (!buildId) return;
  const branch = clean(meta.branch, 80);
  const commit = /^[a-f0-9]{7,64}$/i.test(meta.commitHash ?? '') ? meta.commitHash.slice(0, 8) : '';
  const synthetic = payload.notifierVerification === 'synthetic';
  const fields = [{ name: 'Project', value: 'Everfall Limited Watcher' }];
  if (branch) fields.push({ name: 'Branch', value: branch, inline: true });
  if (commit) fields.push({ name: 'Commit', value: commit, inline: true });
  fields.push({ name: 'Build ID', value: buildId });
  const time = Date.parse(payload.stoppedAt || payload.runningAt || event.metadata?.eventTimestamp);
  return {
    username: 'Everfall Deployments',
    allowed_mentions: { parse: [] },
    embeds: [{
      title: (synthetic ? 'Test only · ' : '') + kinds[event.type].title,
      description: synthetic ? 'Verifies Discord delivery. Everfall Limited Watcher was not deployed.' : undefined,
      color: kinds[event.type].color,
      url: historyUrl,
      fields,
      timestamp: Number.isFinite(time) ? new Date(time).toISOString() : undefined,
    }],
  };
}

export default {
  async queue(batch, env) {
    for (const message of batch.messages) {
      const notice = makeNotice(message.body);
      if (!notice) { message.ack(); continue; }
      const buildId = clean(message.body.payload.buildUuid, 70);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12_000);
      let phase = 'webhook_config';
      try {
        const endpoint = new URL(String(env.DEPLOY_DISCORD_WEBHOOK ?? '').trim());
        if (endpoint.origin !== 'https://discord.com' || endpoint.username || endpoint.password ||
            endpoint.search || endpoint.hash || !/^\/api\/webhooks\/\d+\/[\w-]+$/.test(endpoint.pathname)) {
          throw new Error('Invalid webhook configuration');
        }
        endpoint.searchParams.set('wait', 'true');
        phase = 'discord_request';
        const response = await fetch(endpoint.href, {
          method: 'POST', redirect: 'manual',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(notice), signal: controller.signal,
        });
        if (response.ok) {
          const receipt = await response.json().catch(() => null);
          console.log(JSON.stringify({ event: 'build_notice_delivered', buildId, messageId: receipt?.id ?? null }));
          message.ack();
        } else {
          const delay = Number(response.headers.get('retry-after')) || 30;
          await response.body?.cancel().catch(() => {});
          if (response.status === 429 || response.status >= 500) {
            console.warn(JSON.stringify({ event: 'build_notice_retry', buildId, status: response.status }));
            message.retry({ delaySeconds: Math.ceil(Math.min(300, Math.max(1, delay))) });
          } else {
            console.error(JSON.stringify({ event: 'build_notice_rejected', buildId, status: response.status }));
            message.ack();
          }
        }
      } catch {
        // Never log error objects: fetch errors may contain the secret-bearing URL.
        console.warn(JSON.stringify({ event: 'build_notice_error', buildId, phase }));
        message.retry({ delaySeconds: 30 });
      } finally {
        clearTimeout(timer);
      }
    }
  },
};
