import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { SiteContentConfig } from "../../../shared/siteContent";
import type {
  WebsiteLink,
  WebsiteAppearance,
  EditorialPage,
  NavPlacement,
} from "../../../shared/website";
import { IconPicker } from "@/components/common/IconPicker";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { EDITOR_SELECT } from "./MonitoringControls";
import { PageExtensionsEditor } from "./PageExtensionsEditor";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { WebsiteBoundary, WebsitePreviewContext } from "@/components/layout/WebsiteBoundary";
import { PublicExtraSections } from "@/components/common/PublicExtraSections";
import { ResponsivePreview } from "@/components/common/ResponsivePreview";

const appearanceOptions = {
  width: ["standard", "wide"],
  density: ["compact", "standard", "spacious"],
  typeScale: ["standard", "large"],
  radius: ["small", "standard"],
  header: ["sticky", "static"],
  navigation: ["links", "pills"],
} as const;
const appearanceLabels = {
  width: "Content width",
  density: "Spacing",
  typeScale: "Text size",
  radius: "Corner shape",
  header: "Header position",
  navigation: "Navigation style",
};
export function WebsiteSettingsEditor({
  value,
  onChange,
}: {
  value: SiteContentConfig;
  onChange: (value: SiteContentConfig) => void;
}) {
  const [tab, setTab] = useState("navigation");
  const [previewPage, setPreviewPage] = useState<string | null>(null);
  const patchLink = (index: number, patch: Partial<WebsiteLink>) =>
    onChange({
      ...value,
      navigation: value.navigation.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    });
  const moveLink = (index: number, delta: number) => {
    const items = [...value.navigation];
    [items[index], items[index + delta]] = [items[index + delta], items[index]];
    onChange({ ...value, navigation: items });
  };
  const patchPage = (index: number, patch: Partial<EditorialPage>) =>
    onChange({
      ...value,
      customPages: value.customPages.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Website controls</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="mb-5 flex h-auto flex-wrap justify-start">
            <TabsTrigger value="navigation">Navigation & user menu</TabsTrigger>
            <TabsTrigger value="appearance">Appearance</TabsTrigger>
            <TabsTrigger value="pages">Additional pages</TabsTrigger>
          </TabsList>
          <TabsContent value="navigation" className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Choose where each link appears. Privacy and Terms stay in the
              footer. Logout remains available in the user menu.
            </p>
            {value.navigation.map((item, index) => (
              <details
                key={item.id}
                className="rounded-lg border border-border p-4"
              >
                <summary className="cursor-pointer text-sm font-medium">
                  {item.label || "New link"}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {item.placements.join(", ")}
                    {!item.enabled && " · Hidden"}
                  </span>
                </summary>
                <div className="mt-4 space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="mr-auto flex items-center gap-3 text-sm">
                      Visible
                      <Switch
                        checked={item.enabled}
                        onCheckedChange={(enabled) =>
                          patchLink(index, { enabled })
                        }
                      />
                    </label>
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label={`Move ${item.label} up`}
                      disabled={!index}
                      onClick={() => moveLink(index, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label={`Move ${item.label} down`}
                      disabled={index === value.navigation.length - 1}
                      onClick={() => moveLink(index, 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label={`Remove ${item.label}`}
                      onClick={() =>
                        onChange({
                          ...value,
                          navigation: value.navigation.filter(
                            (_, i) => i !== index,
                          ),
                        })
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-2 text-sm">
                      Label
                      <Input
                        value={item.label}
                        maxLength={80}
                        onChange={(event) =>
                          patchLink(index, { label: event.target.value })
                        }
                      />
                    </label>
                    <label className="space-y-2 text-sm">
                      {item.action === "logout" ? "Action" : "Destination"}
                      <Input
                        value={
                          item.action === "logout"
                            ? "Sign out of the account"
                            : item.url
                        }
                        disabled={item.action === "logout"}
                        placeholder="/features or https://…"
                        maxLength={1000}
                        onChange={(event) =>
                          patchLink(index, { url: event.target.value })
                        }
                      />
                    </label>
                    <label className="space-y-2 text-sm">
                      Audience
                      <select
                        className={EDITOR_SELECT}
                        value={item.audience}
                        onChange={(event) =>
                          patchLink(index, {
                            audience: event.target
                              .value as WebsiteLink["audience"],
                          })
                        }
                      >
                        <option value="everyone">Everyone</option>
                        <option value="members">Signed-in members</option>
                        <option value="admin">Administrator</option>
                      </select>
                    </label>
                    <label className="space-y-2 text-sm">
                      Menu group
                      <Input
                        value={item.group}
                        maxLength={80}
                        onChange={(event) =>
                          patchLink(index, { group: event.target.value })
                        }
                      />
                    </label>
                  </div>
                  <IconPicker
                    value={item.icon}
                    onChange={(icon) => patchLink(index, { icon })}
                  />
                  <fieldset className="flex flex-wrap gap-4">
                    <legend className="mb-2 text-xs text-muted-foreground">
                      Show in
                    </legend>
                    {(
                      [
                        ["header", "Navigation bar"],
                        ["footer", "Footer"],
                        ["account", "User menu"],
                        ["sidebar", "Sidebar"],
                      ] as const
                    ).map(([place, label]) => (
                      <label
                        key={place}
                        className="flex items-center gap-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={item.placements.includes(place)}
                          onChange={(event) =>
                            patchLink(index, {
                              placements: event.target.checked
                                ? [...item.placements, place]
                                : item.placements.filter((p) => p !== place),
                            })
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                </div>
              </details>
            ))}
            <Button
              variant="outline"
              disabled={value.navigation.length >= 48}
              onClick={() =>
                onChange({
                  ...value,
                  navigation: [
                    ...value.navigation,
                    {
                      id: crypto.randomUUID(),
                      label: "New link",
                      url: "/features",
                      icon: "file-text",
                      enabled: true,
                      audience: "everyone",
                      placements: ["header"],
                      group: "Website",
                    },
                  ],
                })
              }
            >
              <Plus className="h-4 w-4" />
              Add link
            </Button>
          </TabsContent>
          <TabsContent value="appearance" className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              {(
                Object.keys(
                  appearanceOptions,
                ) as (keyof typeof appearanceOptions)[]
              ).map((key) => (
                <label key={key} className="space-y-2 text-sm">
                  {appearanceLabels[key]}
                  <select
                    className={EDITOR_SELECT}
                    value={value.appearance[key]}
                    onChange={(event) =>
                      onChange({
                        ...value,
                        appearance: {
                          ...value.appearance,
                          [key]: event.target.value,
                        },
                      })
                    }
                  >
                    {appearanceOptions[key].map((option) => (
                      <option key={option} value={option}>
                        {option[0].toUpperCase() + option.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <fieldset className="space-y-4 border-t border-border pt-4">
              <legend className="text-sm font-medium">User menu profile</legend>
              {(
                [
                  ["showAccountBanner", "Show profile banner"],
                  ["showAccountTag", "Show server tag"],
                  ["showAccountName", "Show name on menu button"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  {label}
                  <Switch
                    checked={value.appearance[key]}
                    onCheckedChange={(checked) =>
                      onChange({
                        ...value,
                        appearance: { ...value.appearance, [key]: checked },
                      })
                    }
                  />
                </label>
              ))}
            </fieldset>
          </TabsContent>
          <TabsContent value="pages" className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Additional pages are public at /pages/your-page. Existing service
              pages keep their own routes.
            </p>
            {value.customPages.map((page, index) => (
              <details
                key={page.id}
                className="rounded-lg border border-border p-4"
              >
                <summary className="cursor-pointer text-sm font-medium">
                  {page.title || "New page"}
                </summary>
                <div className="mt-4 space-y-4">
                  <label className="block space-y-2 text-sm">
                    Page title
                    <Input
                      value={page.title}
                      maxLength={160}
                      onChange={(event) =>
                        patchPage(index, { title: event.target.value })
                      }
                    />
                  </label>
                  <label className="block space-y-2 text-sm">
                    Page address
                    <Input
                      value={page.slug}
                      maxLength={80}
                      onChange={(event) =>
                        patchPage(index, { slug: event.target.value })
                      }
                    />
                    <span className="text-xs text-muted-foreground">
                      /pages/{page.slug}
                    </span>
                  </label>
                  <label className="block space-y-2 text-sm">
                    Description
                    <Input
                      value={page.description}
                      maxLength={400}
                      onChange={(event) =>
                        patchPage(index, { description: event.target.value })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 text-sm">
                    Published page visible
                    <Switch
                      checked={page.enabled}
                      onCheckedChange={(enabled) =>
                        patchPage(index, { enabled })
                      }
                    />
                  </label>
                  <PageExtensionsEditor
                    page={{ extraSections: page.sections }}
                    onChange={(patch) =>
                      patchPage(index, { sections: patch.extraSections || [] })
                    }
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" aria-expanded={previewPage === page.id} onClick={() => setPreviewPage(previewPage === page.id ? null : page.id)}>{previewPage === page.id ? "Hide page preview" : "Preview draft page"}</Button>
                    <Button
                      variant="outline"
                      onClick={() =>
                        onChange({
                          ...value,
                          navigation: [
                            ...value.navigation,
                            {
                              id: crypto.randomUUID(),
                              label: page.title,
                              url: `/pages/${page.slug}`,
                              icon: "file-text",
                              enabled: true,
                              audience: "everyone",
                              placements: ["header"],
                              group: "Website",
                            },
                          ],
                        })
                      }
                    >
                      Add navigation link
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() =>
                        onChange({
                          ...value,
                          customPages: value.customPages.filter(
                            (_, i) => i !== index,
                          ),
                        })
                      }
                    >
                      Remove page
                    </Button>
                  </div>
                  {previewPage === page.id && <div className="max-h-[640px] overflow-auto rounded-lg border border-border"><ResponsivePreview width={window.innerWidth < 768 ? 375 : 1000}><WebsitePreviewContext.Provider value={value}><WebsiteBoundary><PublicLayout><section className="mx-auto max-w-5xl space-y-3 px-4 py-10"><h1 className="text-3xl font-semibold">{page.title}</h1>{page.description && <p className="text-muted-foreground">{page.description}</p>}</section><PublicExtraSections sections={[...page.sections.filter(section => section.after === "start"), ...page.sections.filter(section => section.after !== "start")]} previewMode /></PublicLayout></WebsiteBoundary></WebsitePreviewContext.Provider></ResponsivePreview></div>}
                </div>
              </details>
            ))}
            <Button
              variant="outline"
              disabled={value.customPages.length >= 20}
              onClick={() =>
                onChange({
                  ...value,
                  customPages: [
                    ...value.customPages,
                    {
                      id: crypto.randomUUID(),
                      slug: `page-${value.customPages.length + 1}`,
                      title: "New page",
                      description: "",
                      enabled: true,
                      sections: [],
                    },
                  ],
                })
              }
            >
              <Plus className="h-4 w-4" />
              Add page
            </Button>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
