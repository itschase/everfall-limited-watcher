# Everfall Limited Watcher

Everfall Limited Watcher is a community utility for recording Everfall limited-vehicle availability and delivering configured Discord alerts, widgets and updates. The owner administers the website; server managers control only the Discord servers they are authorized to manage.

## Website administration

The owner needs to edit website copy, page sections, live-module presentation, navigation, user menus and approved styling without writing code. Controls use simple labels, concise help, useful state previews and existing shadcn/ui components.

Website drafts autosave privately. A deliberate review and publication action updates visitors. Published revisions can be restored; conflicting editor sessions must not silently overwrite one another. Preview uses the same page and shell components as the website and does not send alerts or run store checks.

Published content must remain available independently of D1. A database failure must not replace owner-authored content with factory defaults. Saved website content and current operational status have separate freshness: a retained page must never imply that stock or store verification is current. A packaged approved fallback may be older than the active publication and must be identified as such.

## Product and design constraints

Keep the established React 19, TypeScript, TanStack, Tailwind v4 and shadcn-admin architecture. Use the shared PublicLayout, AppShell, VehicleCard and UI primitives. Retain the neutral dark Zinc appearance, semantic status colors, full Everfall Limited Watcher product title and footer-only Privacy/Terms links. Existing owner-controlled badges and copy remain owner content; editor work must not silently remove them.

Presentation configuration does not change authorization, the external checking schedule, verified history, alert destinations or delivery semantics. Preserve historical listings, never broadcast from a server configuration save, and restrict test notifications to designated test servers without default role mentions.

Follow AGENTS.md for legal/privacy review, changelogs, dual-runtime compatibility, dependencies and lockfiles. The December 1 editorial audit describes the broader roadmap; delivery records must distinguish implemented controls from still-planned all-route microcopy and historical reporting work.
