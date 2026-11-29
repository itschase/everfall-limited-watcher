import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function StoreCheckIntervalControl({ value, onChange }: { value: number; onChange: (minutes: number) => void }) {
  const [text, setText] = useState(String(value));
  const [error, setError] = useState("");
  useEffect(() => { setText(String(value)); setError(""); }, [value]);
  const commit = () => {
    const minutes = Number(text);
    if (!text.trim() || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      setError("Enter a whole number from 1 to 1,440 minutes.");
      return;
    }
    setError("");
    setText(String(minutes));
    onChange(minutes);
  };
  return <div className="space-y-2">
    <Label htmlFor="store-check-interval">Expected store check interval (minutes)</Label>
    <Input id="store-check-interval" type="number" min={1} max={1440} step={1} value={text}
      aria-invalid={Boolean(error)} aria-describedby="store-check-interval-help store-check-interval-error"
      onChange={event => { setText(event.target.value); setError(""); }} onBlur={commit}
      onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />
    <p id="store-check-interval-help" className="text-xs text-muted-foreground">Used by website timing labels and Discord activity countdowns. Changes save when you leave the field. Match your external checker's interval; this does not reschedule it or change request cooldowns.</p>
    <p id="store-check-interval-error" className="text-xs text-destructive" aria-live="polite">{error}</p>
  </div>;
}
