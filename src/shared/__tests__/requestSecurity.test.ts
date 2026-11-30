import test from "node:test";
import assert from "node:assert/strict";
import { isSameOriginMutation } from "../requestSecurity";
import { isOAuthSuccessMessage } from "../oauthMessage";
import {
  createSessionToken, handleAuthHandoff, handleSaveConfig,
  handleSaveGuildSettings, handleTestAlert, handleManualPull,
} from "../../admin";
import { handleApiRequest } from "../../api";
import worker from "../../index";

test("mutation provenance rejects foreign and sibling sites, null origins and forged forwarding headers", () => {
  const url = "https://watcher.example.test/api/admin/embed-config";
  const rejected: Record<string, string>[] = [
    { origin: "https://attacker.test" },
    { origin: "https://sibling.example.test", "sec-fetch-site": "same-site" },
    { origin: "null" },
    { origin: "https://watcher.example.test", "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
    { referer: "https://attacker.test/form" },
    { origin: "https://attacker.test", "x-forwarded-host": "attacker.test" },
  ];
  for (const headers of rejected) {
    assert.equal(isSameOriginMutation(new Request(url, { method: "POST", headers })), false);
  }
  const accepted: Record<string, string>[] = [
    { origin: "https://watcher.example.test" },
    { referer: "https://watcher.example.test/dashboard" },
    { "sec-fetch-site": "same-origin" },
    {}, // Non-browser clients retain the existing API contract.
  ];
  for (const headers of accepted) {
    assert.equal(isSameOriginMutation(new Request(url, { method: "POST", headers })), true);
  }
});

test("OAuth messages require the active popup, exact app origin, handoff and local destination", () => {
  const popup = {};
  for (const origin of ["https://watcher.example.test", "https://preview.run.app"]) {
    const event = { origin, source: popup, data: { type: "OAUTH_AUTH_SUCCESS", handoff: "fixture", destination: "/dashboard" } };
    assert.equal(isOAuthSuccessMessage(event, origin, popup), true);
    assert.equal(isOAuthSuccessMessage({ ...event, origin: "https://attacker.test" }, origin, popup), false);
    assert.equal(isOAuthSuccessMessage({ ...event, source: {} }, origin, popup), false);
    assert.equal(isOAuthSuccessMessage(event, origin, null), false);
    for (const data of [null, "invalid", { ...event.data, handoff: "" }, { ...event.data, destination: "https://attacker.test" }]) {
      assert.equal(isOAuthSuccessMessage({ ...event, data }, origin, popup), false);
    }
  }
});

test("legacy mutation handlers reject foreign forms before authentication, parsing or storage", async () => {
  for (const handler of [handleAuthHandoff, handleSaveConfig, handleSaveGuildSettings, handleTestAlert, handleManualPull]) {
    const response = await handler(new Request("https://watcher.example.test/action", {
      method: "POST", headers: { origin: "https://sibling.example.test", "sec-fetch-site": "same-site" },
    }), {});
    assert.equal(response.status, 403, handler.name);
  }
  const request = new Request("https://watcher.example.test/api/admin/embed-config", {
    method: "PUT", headers: { origin: "https://attacker.test", "x-forwarded-host": "attacker.test" },
  });
  assert.equal((await handleApiRequest(request, {}, new URL(request.url)))?.status, 403);
});

test("maintenance cookies cannot authorize GET triggers or cross-origin POSTs", async () => {
  const secret = "fixture-maintenance-session-secret";
  const adminId = "123456789012345678";
  const cookie = `everfall_session=${await createSessionToken(adminId, "fixture", "", secret)}`;
  const env = { DISCORD_CLIENT_SECRET: secret, DISCORD_PRIMARY_ADMINISTRATOR: adminId };
  for (const path of ["/cron", "/register-commands"]) {
    for (const method of ["GET", "POST"]) {
      const request = new Request(`https://watcher.example.test${path}`, {
        method, headers: { cookie, origin: "https://attacker.test" },
      });
      const response = await worker.fetch(request, env, {} as ExecutionContext);
      assert.equal(response.status, 401);
    }
  }
});
