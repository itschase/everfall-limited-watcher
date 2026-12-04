import type { ReactNode } from "react";
import { InsertWebsiteValue, EDITOR_SELECT } from "./MonitoringControls";
import { PUBLIC_SECTION_LABELS } from "../../../shared/publicSectionCopy";
import {
  PublicPageExtensions,
  PublicContentSection,
} from "../../../shared/pageSections";
import { ArrowDown, ArrowUp, Copy, RotateCcw, Trash2 } from "lucide-react";
import { IconPicker } from "@/components/common/IconPicker";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export function PageExtensionsEditor({
  page,
  onChange,
  builtins = [],
  fixedBotInstall = false,
  communityInviteControl,
}: {
  page: PublicPageExtensions;
  builtins?: readonly string[];
  fixedBotInstall?: boolean;
  communityInviteControl?: ReactNode;
  onChange: (patch: PublicPageExtensions) => void;
}) {
  const sections = page.extraSections || [];
  const patch = (index: number, changes: Partial<PublicContentSection>) =>
    onChange({
      extraSections: sections.map((item, i) =>
        i === index ? { ...item, ...changes } : item,
      ),
    });
  const move = (index: number, delta: number) => {
    const next = [...sections];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    onChange({ extraSections: next });
  };
  const fresh = (): PublicContentSection => ({
    kind: "text", after: "end",
    id: crypto.randomUUID(),
    title: "New section",
    body: "",
    icon: "none",
    enabled: true,
    buttonLabel: "",
    buttonUrl: "",
    alignment: "left",
    style: "subtle",
    spacing: "standard",
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sections & modules</CardTitle>
        <CardDescription>
          Use structured paragraphs, information cards, or CTAs. Leave a
          destination blank to keep the default. Choose where sections appear among the built-in content.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {Object.keys(page.sectionText || {}).length > 0 && <details className="rounded-lg border border-border p-3"><summary className="cursor-pointer text-sm font-medium">Additional page text ({Object.keys(page.sectionText || {}).length})</summary><div className="mt-4 space-y-4">{Object.entries(page.sectionText || {}).map(([id, text]) => <div key={id} className="space-y-1.5"><label htmlFor={`page-copy-${id}`} className="block text-xs text-muted-foreground">{PUBLIC_SECTION_LABELS[id] || "Page text"}</label><textarea id={`page-copy-${id}`} rows={3} maxLength={2400} value={text} className="w-full rounded-md border border-input bg-background p-3 text-sm" onChange={event => onChange({ sectionText: { ...page.sectionText, [id]: event.target.value } })} /></div>)}</div></details>}
      <div className="grid gap-3 @2xl/main:grid-cols-2">
          {fixedBotInstall ? (
            <div className="space-y-1 text-sm">
              <p className="font-medium">Add to Discord destination</p>
              <p className="text-muted-foreground">Always opens the bot installation. It does not use the community invite.</p>
            </div>
          ) : <label className="space-y-1 text-sm">
            Primary button destination
            <Input
              value={page.primaryCtaUrl || ""}
              onChange={(event) =>
                onChange({ primaryCtaUrl: event.target.value })
              }
              placeholder="Default, /path, or https://…"
            />
          </label>}
          <label className="space-y-1 text-sm">
            Secondary button destination
            <Input
              value={page.secondaryCtaUrl || ""}
              onChange={(event) =>
                onChange({ secondaryCtaUrl: event.target.value })
              }
              placeholder="Default, /path, or https://…"
            />
          </label>
        </div>
        {communityInviteControl}
        {sections.map((section, index) => (
          <details
            key={section.id}
            className="rounded-lg border border-border p-3"
            open={undefined}
          >
            <summary className="cursor-pointer break-words text-sm font-medium">
              {index + 1}. {section.title || "Untitled section"}
              {!section.enabled && " (Hidden)"}
            </summary>
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="mr-auto flex items-center gap-2 text-xs">
                  Enabled
                  <Switch
                    checked={section.enabled}
                    onCheckedChange={(enabled) => patch(index, { enabled })}
                  />
                </label>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Move section up"
                  disabled={!index}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Move section down"
                  disabled={index === sections.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Duplicate section"
                  disabled={sections.length >= 16}
                  onClick={() =>
                    onChange({
                      extraSections: [
                        ...sections.slice(0, index + 1),
                        {
                          ...section,
                          id: crypto.randomUUID(),
                          title: `${section.title} copy`,
                        },
                        ...sections.slice(index + 1),
                      ],
                    })
                  }
                >
                  <Copy />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Reset section"
                  onClick={() => patch(index, { ...fresh(), id: section.id })}
                >
                  <RotateCcw />
                </Button>
                <Button
                  size="icon"
                  variant="destructive"
                  aria-label="Remove section"
                  onClick={() =>
                    onChange({
                      extraSections: sections.filter((_, i) => i !== index),
                    })
                  }
                >
                  <Trash2 />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-2 text-sm">Module<select className={EDITOR_SELECT} value={section.kind || "text"} onChange={event=>patch(index,{kind:event.target.value as PublicContentSection['kind']})}><option value="text">Text & button</option><option value="monitoring">Store monitoring</option><option value="cadence">Check frequency</option><option value="statistics">Public vehicle counts</option><option value="latest_drops">Latest public drops</option></select></label><label className="space-y-2 text-sm">Placement<select className={EDITOR_SELECT} value={section.after || "end"} onChange={event=>patch(index,{after:event.target.value})}><option value="start">At the beginning</option>{builtins.map(key=><option key={key} value={key}>After {key.replaceAll("_"," ")}</option>)}<option value="end">At the end</option></select></label></div>
              <label className="block space-y-1 text-sm">
                Section title
                <Input
                  value={section.title}
                  maxLength={160}
                  onChange={(event) =>
                    patch(index, { title: event.target.value })
                  }
                />
              </label>
              <label className="block space-y-1 text-sm">
                Paragraphs
                <textarea
                  className="w-full rounded-md border border-input bg-background p-3 text-sm"
                  rows={4}
                  maxLength={2400}
                  value={section.body}
                  onChange={(event) =>
                    patch(index, { body: event.target.value })
                  }
                />
              </label>
              <InsertWebsiteValue onInsert={token => patch(index, { body: section.body + token })} />
              <IconPicker
                value={section.icon}
                fallback="none"
                onChange={(icon) => patch(index, { icon })}
              />
              <div className="grid gap-3 @2xl/main:grid-cols-2">
                <label className="space-y-1 text-sm">
                  Button label
                  <Input
                    value={section.buttonLabel}
                    maxLength={60}
                    onChange={(event) =>
                      patch(index, { buttonLabel: event.target.value })
                    }
                  />
                </label>
                <label className="space-y-1 text-sm">
                  Button destination
                  <Input
                    value={section.buttonUrl}
                    onChange={(event) =>
                      patch(index, { buttonUrl: event.target.value })
                    }
                    placeholder="/path or https://…"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-3">
                {(
                  [
                    "alignment",
                    "style",
                    "spacing",
                    "contentWidth",
                    "iconSize",
                    "buttonStyle",
                  ] as const
                ).map((key) => (
                  <label key={key} className="space-y-1 text-xs capitalize">
                    {key === "contentWidth"
                      ? "Content width"
                      : key === "iconSize"
                        ? "Icon size"
                        : key === "buttonStyle"
                          ? "Button style"
                          : key}
                    <select
                      className="ml-2 rounded-md border border-input bg-background p-2"
                      value={
                        section[key] ||
                        (key === "contentWidth"
                          ? "standard"
                          : key === "iconSize"
                            ? "medium"
                            : "outline")
                      }
                      onChange={(event) =>
                        patch(index, { [key]: event.target.value })
                      }
                    >
                      {(key === "alignment"
                        ? ["left", "center"]
                        : key === "style"
                          ? ["subtle", "bordered", "elevated"]
                          : key === "spacing"
                            ? ["compact", "standard", "spacious"]
                            : key === "contentWidth"
                              ? ["standard", "wide"]
                              : key === "iconSize"
                                ? ["small", "medium", "large"]
                                : ["outline", "primary"]
                      ).map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          </details>
        ))}
        <Button
          variant="secondary"
          disabled={sections.length >= 16}
          onClick={() => onChange({ extraSections: [...sections, fresh()] })}
        >
          Add Section
        </Button>
      </CardContent>
    </Card>
  );
}
