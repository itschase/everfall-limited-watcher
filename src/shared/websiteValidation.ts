import { normalizeCommunityInvite } from "./platformServer";
import type { SitePagesConfig } from "./presentation";
import { safePageDestination, type PublicContentSection } from "./pageSections";
import { WEBSITE_VALUES } from "./website";
import { LEGAL_BODY_LIMIT, LEGAL_SECTION_LIMIT } from "./legalContent";

export function websiteDraftErrors(
  pages: Partial<SitePagesConfig> | undefined,
): string[] {
  const errors: string[] = [];
  if (!pages) return errors;
  const communityLink = pages.home?.communityCtaUrl;
  if (communityLink !== undefined && (typeof communityLink !== "string" ||
    (communityLink.trim() && !normalizeCommunityInvite(communityLink)))) {
    errors.push("Join the Discord: enter an HTTPS Discord server invite or leave it blank.");
  }
  for (const key of Object.keys(pages))
    if (
      !["site", "home", "features", "about", "privacy", "terms"].includes(
        key,
      ) ||
      !pages[key as keyof SitePagesConfig] ||
      typeof pages[key as keyof SitePagesConfig] !== "object" ||
      Array.isArray(pages[key as keyof SitePagesConfig])
    )
      errors.push("Choose a valid website page to save.");
  const sections = (
    items: PublicContentSection[] | undefined,
    label: string,
  ) => {
    if (items === undefined) return;
    if (!Array.isArray(items) || items.length > 16) {
      errors.push(`${label}: use at most 16 additional modules.`);
      return;
    }
    const ids = new Set<string>();
    for (const item of items) {
      if (
        !item ||
        typeof item !== "object" ||
        typeof item.id !== "string" ||
        ids.has(item.id)
      ) {
        errors.push(`${label}: modules need unique identifiers.`);
        continue;
      }
      ids.add(item.id);
      if (
        typeof item.title !== "string" ||
        item.title.length > 160 ||
        typeof item.body !== "string" ||
        item.body.length > 2400
      )
        errors.push(
          `${label}: section headings or text exceed the supported length.`,
        );
      if (item.buttonUrl && !safePageDestination(item.buttonUrl))
        errors.push(
          `${label}: use an internal path or HTTPS button destination.`,
        );
    }
  };
  for (const key of ["home", "features", "about"] as const)
    sections(pages[key]?.extraSections, key);
  for (const key of ["privacy", "terms"] as const) {
    const doc = pages[key];
    if (!doc) continue;
    if (
      !Array.isArray(doc.sections) ||
      doc.sections.length > LEGAL_SECTION_LIMIT
    ) {
      errors.push(`${key}: use at most ${LEGAL_SECTION_LIMIT} clauses.`);
      continue;
    }
    if (
      doc.sections.some(
        (item) =>
          !item ||
          typeof item.heading !== "string" ||
          typeof item.body !== "string" ||
          item.body.length > LEGAL_BODY_LIMIT ||
          item.heading.length > 160,
      )
    )
      errors.push(`${key}: a clause is invalid or too long.`);
    for (const field of [
      "signInHeading",
      "deliveryHeading",
      "publicationHeading",
      "signInNotice",
      "deliveryNotice",
      "publicationNotice",
    ] as const)
      if (
        doc[field] !== undefined &&
        (typeof doc[field] !== "string" ||
          doc[field]!.length > (field.endsWith("Heading") ? 160 : 2400))
      )
        errors.push(`${key}: an additional notice is too long.`);
  }
  const site = pages.site;
  if (site) {
    if (site.navigation !== undefined) {
      if (!Array.isArray(site.navigation) || site.navigation.length > 48)
        errors.push("Use at most 48 navigation links.");
      else
        for (const item of site.navigation)
          if (
            !item ||
            typeof item.label !== "string" ||
            !item.label.trim() ||
            item.label.length > 80 ||
            (!item.action && !safePageDestination(item.url))
          )
            errors.push(
              "Each navigation link needs a label and a valid internal path or HTTPS destination.",
            );
    }
    if (site.customPages !== undefined) {
      if (!Array.isArray(site.customPages) || site.customPages.length > 20)
        errors.push("Use at most 20 additional pages.");
      else {
        const slugs = new Set<string>();
        for (const item of site.customPages) {
          if (
            !item ||
            typeof item.slug !== "string" ||
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug) ||
            item.slug.length > 80 ||
            slugs.has(item.slug)
          ) {
            errors.push(
              "Page addresses must be unique and use lowercase letters, numbers and hyphens.",
            );
            continue;
          }
          slugs.add(item.slug);
          sections(item.sections, item.title || item.slug);
        }
      }
    }
  }
  return [...new Set(errors)];
}
export function websitePublicationErrors(pages: SitePagesConfig) {
  const errors = websiteDraftErrors(pages);
  const check = (value: string, label: string) => {
    for (const token of value.match(/\{[a-z_]+\}/g) || [])
      if (!WEBSITE_VALUES.some(([allowed]) => allowed === token))
        errors.push(`${label}: unsupported value ${token}.`);
  };
  for (const [key, value] of Object.entries(pages.site.monitoring.copy))
    check(value, `Monitoring ${key}`);
  for (const page of [
    pages.home,
    pages.features,
    pages.about,
    ...pages.site.customPages.map((page) => ({ extraSections: page.sections })),
  ])
    for (const section of page.extraSections || []) {
      check(section.title, "Module title");
      check(section.body, "Module text");
    }
  return [...new Set(errors)];
}
