import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PlatformServerConfig } from "../../../shared/platformServer";

const path = "/api/admin/platform-server";
const key = ["platform-server"];
export function PlatformServerControls() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: key, queryFn: () => apiFetch<PlatformServerConfig>(path) });
  const [draft, setDraft] = useState<PlatformServerConfig | null>(null);
  useEffect(() => { if (query.data) setDraft(query.data); }, [query.data]);
  const mutation = useMutation({
    mutationFn: (operation: "save" | "publish" | "invite") => apiFetch<PlatformServerConfig>(operation === "save" ? path : `${path}/${operation}`, {
      method: operation === "save" ? "PUT" : "POST",
      body: JSON.stringify(operation === "save" ? draft : {}),
    }),
    onSuccess: (data) => {
      client.setQueryData(key, data);
      void client.invalidateQueries({ queryKey: ["public-presentation"] });
      toast.success("Public server updated.");
    },
    onError: (error) => toast.error(error.message),
  });
  if (query.error) return <p role="alert">{query.error.message}<Button onClick={() => query.refetch()}>Retry</Button></p>;
  if (!draft) return <p>Loading public server settings…</p>;
  const dirty = JSON.stringify(draft) !== JSON.stringify(query.data);
  return <Card>
    <CardHeader><CardTitle>Public Discord server</CardTitle><CardDescription>Choose the server visitors can join and save its welcome message. Publish sends or updates that message in the selected channel.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="platform-guild">Server ID</Label><Input id="platform-guild" value={draft.guildId || ""} onChange={event => setDraft({ ...draft, guildId: event.target.value })} /></div>
        <div className="space-y-2"><Label htmlFor="platform-channel">Channel ID</Label><Input id="platform-channel" value={draft.channelId || ""} onChange={event => setDraft({ ...draft, channelId: event.target.value })} /></div>
      </div>
      <div className="space-y-2"><Label htmlFor="platform-title">Message title</Label><Input id="platform-title" maxLength={256} value={draft.embed.title} onChange={event => setDraft({ ...draft, embed: { ...draft.embed, title: event.target.value } })} /></div>
      <div className="space-y-2"><Label htmlFor="platform-description">Message description</Label><textarea id="platform-description" className="min-h-32 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm" maxLength={4096} value={draft.embed.description} onChange={event => setDraft({ ...draft, embed: { ...draft.embed, description: event.target.value } })} /></div>
      <div className="space-y-2"><Label htmlFor="platform-image">Image URL</Label><Input id="platform-image" type="url" value={draft.embed.imageUrl} onChange={event => setDraft({ ...draft, embed: { ...draft.embed, imageUrl: event.target.value } })} /></div>
      <div className="space-y-2"><Label htmlFor="platform-button">Install button label</Label><Input id="platform-button" maxLength={80} value={draft.embed.buttonLabel} onChange={event => setDraft({ ...draft, embed: { ...draft.embed, buttonLabel: event.target.value } })} /></div>
      {draft.joinUrl && <p className="text-sm"><a className="underline" href={draft.joinUrl} target="_blank" rel="noopener noreferrer">Open public invite</a></p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={mutation.isPending || !dirty} onClick={() => mutation.mutate("save")}>Save settings</Button>
        <Button variant="outline" disabled={mutation.isPending || dirty || !draft.channelId} onClick={() => mutation.mutate("publish")}>{draft.messageId ? "Update welcome message" : "Publish welcome message"}</Button>
        <Button variant="outline" disabled={mutation.isPending || dirty || !draft.channelId} onClick={() => mutation.mutate("invite")}>Refresh invite</Button>
      </div>
      {dirty && <p className="text-sm text-muted-foreground">Save changes before publishing.</p>}
    </CardContent>
  </Card>;
}
