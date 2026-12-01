import {
  createDefaultPresentationConfig,
  normalizeHeroConfig,
  normalizeSitePagesConfig,
  type PresentationConfigBundle,
  type SitePagesConfig,
  type HeroConfig,
} from "./shared/presentation";
import { legalContentErrors } from "./shared/legalContent";
import {
  websiteDraftErrors,
  websitePublicationErrors,
} from "./shared/websiteValidation";

export const SITE_STATE_KEY = "website/editor-state-v1.json";
const PREFIX = "website/revisions/";
const MAX_BYTES = 2 * 1024 * 1024;
const HISTORY_LIMIT = 30;
export interface PublicSiteContent {
  version: number;
  updatedAt: number;
  announcements: PresentationConfigBundle["announcements"];
  widgetDefault: PresentationConfigBundle["widgetDefault"];
  hero: HeroConfig;
  pages: SitePagesConfig;
}
export interface SiteRevision {
  id: string;
  version: number;
  publishedAt: number;
  hash: string;
}
export interface SiteEditorState {
  schema: 1;
  revision: number;
  draftUpdatedAt: number;
  draft: { pages: SitePagesConfig; hero: HeroConfig };
  published: PublicSiteContent;
  active: SiteRevision;
  history: SiteRevision[];
  operationalSyncedVersion?: number;
  templateSourceVersion?: number;
}
export class SiteEditorError extends Error {
  constructor(
    message: string,
    public status = 409,
  ) {
    super(message);
  }
}
type SiteEnv = { MEDIA_BUCKET?: R2Bucket };
function encode(value: unknown) {
  const json = JSON.stringify(value);
  if (new TextEncoder().encode(json).byteLength > MAX_BYTES)
    throw new SiteEditorError(
      "Website content is too large. Shorten sections or remove unused modules.",
      400,
    );
  return json;
}
export function projectPublicSite(
  bundle: PresentationConfigBundle,
): PublicSiteContent {
  // Explicit projection: never serialize sessions, editor identity or server configuration.
  return {
    version: bundle.version,
    updatedAt: bundle.updatedAt,
    announcements: bundle.announcements,
    widgetDefault: bundle.widgetDefault,
    hero: normalizeHeroConfig(bundle.hero),
    pages: normalizeSitePagesConfig(bundle.pages),
  };
}

export function publicSiteView(content: PublicSiteContent): PublicSiteContent {
  return { ...content, pages: { ...content.pages, site: { ...content.pages.site, customPages: content.pages.site.customPages.filter(page => page.enabled) } } };
}
async function digest(value: unknown) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(encode(value)),
      ),
    ),
  )
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
async function readJson(
  bucket: R2Bucket,
  key: string,
): Promise<{ value: unknown; etag: string } | null> {
  const object = await bucket.get(key);
  if (!object) return null;
  if (object.size > MAX_BYTES) {
    await object.body.cancel();
    throw new SiteEditorError(
      "Saved website content exceeds the supported size.",
      503,
    );
  }
  return {
    value: JSON.parse(new TextDecoder().decode(await object.arrayBuffer())),
    etag: object.etag,
  };
}
function validContent(value: any): value is PublicSiteContent {
  return (
    value &&
    Number.isSafeInteger(value.version) &&
    value.hero &&
    value.pages &&
    ["home", "features", "about", "site", "privacy", "terms"].every(
      (key) => value.pages[key] && typeof value.pages[key] === "object",
    ) &&
    value.announcements?.inStock &&
    value.announcements?.soldOut &&
    value.widgetDefault
  );
}
export async function readSiteState(
  env: SiteEnv,
): Promise<{ state: SiteEditorState; etag: string } | null> {
  if (!env.MEDIA_BUCKET) return null;
  const saved = await readJson(env.MEDIA_BUCKET, SITE_STATE_KEY);
  if (!saved) return null;
  const state = saved.value as SiteEditorState;
  if (
    state.schema !== 1 ||
    !Number.isSafeInteger(state.revision) ||
    !validContent(state.published) ||
    !state.draft?.pages ||
    !state.draft.hero ||
    !Array.isArray(state.history) ||
    !state.active?.id
  )
    throw new SiteEditorError(
      "Saved website publication needs repair. Existing content has not been replaced.",
      503,
    );
  if (
    state.active.version !== state.published.version ||
    (await digest(state.published)) !== state.active.hash
  )
    throw new SiteEditorError(
      "The website publication could not be verified. Existing content has not been replaced.",
      503,
    );
  return { state, etag: saved.etag };
}
export async function readPublishedSite(
  env: SiteEnv,
): Promise<PublicSiteContent | null> {
  return (await readSiteState(env))?.state.published ?? null;
}
function requireBucket(env: SiteEnv): R2Bucket {
  if (!env.MEDIA_BUCKET)
    throw new SiteEditorError(
      "Website publishing storage is unavailable. Your current publication is unchanged.",
      503,
    );
  return env.MEDIA_BUCKET;
}
async function immutableRevision(
  bucket: R2Bucket,
  content: PublicSiteContent,
): Promise<SiteRevision> {
  const revision = {
    id: crypto.randomUUID(),
    version: content.version,
    publishedAt: Date.now(),
    hash: await digest(content),
  };
  const key = PREFIX + revision.id + ".json";
  const result = await bucket.put(
    key,
    encode({ schema: 1, revision, content }),
    {
      onlyIf: { etagDoesNotMatch: "*" },
      httpMetadata: { contentType: "application/json" },
    },
  );
  if (!result)
    throw new SiteEditorError(
      "Could not store the website revision. Please retry.",
      503,
    );
  const verify = await readJson(bucket, key);
  if (
    !verify ||
    (await digest((verify.value as any).content)) !== revision.hash
  )
    throw new SiteEditorError(
      "Website revision verification failed. Your current publication is unchanged.",
      503,
    );
  return revision;
}
export async function ensureSiteState(
  env: SiteEnv,
  loadCurrent: () => Promise<PresentationConfigBundle>,
) {
  const found = await readSiteState(env);
  if (found) return found;
  const bucket = requireBucket(env);
  // Bootstrap only from a successful read of the currently published configuration.
  // A D1 exception is propagated; it must never turn into approval of factory defaults.
  const content = projectPublicSite(await loadCurrent());
  const active = await immutableRevision(bucket, content);
  const state: SiteEditorState = {
    schema: 1,
    revision: 1,
    draftUpdatedAt: Date.now(),
    draft: { pages: content.pages, hero: content.hero },
    published: content,
    active,
    history: [active],
    operationalSyncedVersion: content.version,
    templateSourceVersion: content.version,
  };
  await bucket.put(SITE_STATE_KEY, encode(state), {
    onlyIf: { etagDoesNotMatch: "*" },
    httpMetadata: { contentType: "application/json" },
  });
  const saved = await readSiteState(env);
  if (!saved)
    throw new SiteEditorError(
      "Website initialization could not be confirmed. Please retry.",
      503,
    );
  return saved;
}
export function editorBundle(state: SiteEditorState): PresentationConfigBundle {
  return {
    ...createDefaultPresentationConfig(),
    ...state.published,
    pages: state.draft.pages,
    hero: state.draft.hero,
  };
}
export function publicationSummary(state: SiteEditorState, detailed = true) {
  const changes: { field: string; before: string; after: string }[] = [];
  const compare = (before: unknown, after: unknown, path: string[]) => {
    if (JSON.stringify(before) === JSON.stringify(after) || changes.length >= 200) return;
    if (before && after && typeof before === "object" && typeof after === "object") {
      for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) compare((before as Record<string, unknown>)[key], (after as Record<string, unknown>)[key], [...path, key]);
    } else changes.push({ field: path.join(" › ").replace(/([a-z])([A-Z])/g, "$1 $2"), before: String(before === undefined ? "Not set" : typeof before === "object" ? JSON.stringify(before) : before).slice(0, 800), after: String(after === undefined ? "Removed" : typeof after === "object" ? JSON.stringify(after) : after).slice(0, 800) });
  };
  if (detailed) compare({ pages: state.published.pages, hero: state.published.hero }, state.draft, []);
  return {
    ...(detailed ? { changes } : {}),
    revision: state.revision,
    active: state.active,
    draftUpdatedAt: state.draftUpdatedAt,
    history: state.history,
    changedPages: Object.keys(state.draft.pages).filter(
      (key) =>
        JSON.stringify(state.draft.pages[key as keyof SitePagesConfig]) !==
        JSON.stringify(state.published.pages[key as keyof SitePagesConfig]),
    ),
    operationalSyncPending:
      state.operationalSyncedVersion !== state.published.version,
    hasDraft:
      JSON.stringify(state.draft) !==
      JSON.stringify({
        pages: state.published.pages,
        hero: state.published.hero,
      }),
    pageCount: 5 + state.draft.pages.site.customPages.length,
    moduleCount: [
      state.draft.pages.home,
      state.draft.pages.features,
      state.draft.pages.about,
    ].reduce(
      (count, page) =>
        count +
        (page.sectionOrder?.length || 0) +
        (page.extraSections?.length || 0),
      0,
    ),
  };
}
export async function markSiteOperationalSync(env: SiteEnv, version: number) {
  const saved = await readSiteState(env);
  if (!saved || saved.state.published.version !== version)
    throw new SiteEditorError(
      "A newer publication is waiting to synchronize. Retry synchronization.",
    );
  return replaceState(
    env,
    { ...saved.state, operationalSyncedVersion: version },
    saved.etag,
  );
}
async function replaceState(
  env: SiteEnv,
  state: SiteEditorState,
  etag: string,
) {
  const bucket = requireBucket(env);
  let result;
  try {
    result = await bucket.put(SITE_STATE_KEY, encode(state), {
      onlyIf: { etagMatches: etag },
      httpMetadata: { contentType: "application/json" },
    });
  } catch {
    const confirmed = await readSiteState(env).catch(() => null);
    if (confirmed && JSON.stringify(confirmed.state) === JSON.stringify(state))
      return confirmed.state;
    throw new SiteEditorError(
      "The save outcome could not be confirmed. Reload before retrying; the active publication may have changed.",
      503,
    );
  }
  if (!result)
    throw new SiteEditorError(
      "This draft changed in another tab. Reload before saving; your local edits are still here.",
    );
  return state;
}
export async function saveSiteDraft(
  env: SiteEnv,
  expected: number,
  patch: { pages?: Partial<SitePagesConfig>; hero?: HeroConfig },
) {
  const saved = await readSiteState(env);
  if (!saved || saved.state.revision !== expected)
    throw new SiteEditorError(
      "This draft changed in another tab. Reload before saving; your local edits are still here.",
    );
  if (!patch || typeof patch !== "object" || (!patch.pages && !patch.hero))
    throw new SiteEditorError("No page changes were provided.", 400);
  if (
    patch.pages !== undefined &&
    (!patch.pages ||
      typeof patch.pages !== "object" ||
      Array.isArray(patch.pages))
  )
    throw new SiteEditorError("Page changes must be an object.", 400);
  const draftErrors = websiteDraftErrors(patch.pages);
  if (draftErrors.length) throw new SiteEditorError(draftErrors.join(" "), 400);
  const minutes = patch.pages?.site?.storeCheckIntervalMinutes;
  if (
    minutes !== undefined &&
    (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
  )
    throw new SiteEditorError(
      "Expected check interval must be from 1 to 1,440 minutes.",
      400,
    );
  const pages = normalizeSitePagesConfig(
    { ...saved.state.draft.pages, ...patch.pages },
    saved.state.draft.pages,
  );
  const hero = patch.hero
    ? normalizeHeroConfig(patch.hero)
    : saved.state.draft.hero;
  return replaceState(
    env,
    {
      ...saved.state,
      revision: expected + 1,
      draftUpdatedAt: Date.now(),
      draft: { pages, hero },
    },
    saved.etag,
  );
}
export async function publishSite(
  env: SiteEnv,
  expected: number,
  restoreId?: string,
) {
  const saved = await readSiteState(env);
  if (!saved || saved.state.revision !== expected)
    throw new SiteEditorError(
      "The website changed in another tab. Reload and review before publishing.",
    );
  let draft = saved.state.draft;
  if (restoreId) {
    const revision = saved.state.history.find((item) => item.id === restoreId);
    if (!revision)
      throw new SiteEditorError("That revision is no longer available.", 404);
    const old = (
      await readJson(requireBucket(env), PREFIX + restoreId + ".json")
    )?.value as any;
    if (
      !validContent(old?.content) ||
      (await digest(old.content)) !== revision.hash
    )
      throw new SiteEditorError(
        "The selected revision could not be verified.",
        503,
      );
    draft = { pages: old.content.pages, hero: old.content.hero };
  }
  const errors = [
    ...legalContentErrors(draft.pages),
    ...websitePublicationErrors(draft.pages),
  ];
  if (errors.length) throw new SiteEditorError(errors.join(" "), 400);
  const content = {
    ...saved.state.published,
    ...draft,
    version: Math.max(Date.now(), saved.state.published.version + 1),
    updatedAt: Date.now(),
  };
  const active = await immutableRevision(requireBucket(env), content);
  const history = [active, ...saved.state.history].slice(0, HISTORY_LIMIT);
  const state = await replaceState(
    env,
    {
      ...saved.state,
      revision: expected + 1,
      draftUpdatedAt: Date.now(),
      draft,
      published: content,
      active,
      history,
    },
    saved.etag,
  );
  // A failed cleanup cannot roll back a completed activation. Orphaned revisions
  // from interrupted publications contain public content only and remain private.
  for (const old of saved.state.history.slice(HISTORY_LIMIT - 1))
    await requireBucket(env)
      .delete(PREFIX + old.id + ".json")
      .catch(() => console.warn("Website revision cleanup is pending."));
  return state;
}

/** Existing Discord template saves also update their public previews, without publishing page drafts. */
export async function syncPublishedSiteTemplates(
  env: SiteEnv,
  bundle: PresentationConfigBundle,
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const saved = await readSiteState(env);
    if (!saved || (saved.state.templateSourceVersion ?? 0) >= bundle.version)
      return;
    const changed =
      JSON.stringify(saved.state.published.announcements) !==
        JSON.stringify(bundle.announcements) ||
      JSON.stringify(saved.state.published.widgetDefault) !==
        JSON.stringify(bundle.widgetDefault);
    if (!changed) return;
    const content = {
      ...saved.state.published,
      announcements: bundle.announcements,
      widgetDefault: bundle.widgetDefault,
      version: Math.max(Date.now(), saved.state.published.version + 1),
      updatedAt: Date.now(),
    };
    const active = await immutableRevision(requireBucket(env), content);
    try {
      await replaceState(
        env,
        {
          ...saved.state,
          revision: saved.state.revision + 1,
          templateSourceVersion: bundle.version,
          published: content,
          active,
          history: [active, ...saved.state.history].slice(0, HISTORY_LIMIT),
          operationalSyncedVersion:
            saved.state.operationalSyncedVersion ===
            saved.state.published.version
              ? content.version
              : saved.state.operationalSyncedVersion,
        },
        saved.etag,
      );
      return;
    } catch (error) {
      if (
        !(error instanceof SiteEditorError) ||
        error.status !== 409 ||
        attempt === 2
      )
        throw error;
    }
  }
}
