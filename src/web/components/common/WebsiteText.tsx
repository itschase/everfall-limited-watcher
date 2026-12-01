import { fillWebsiteValues } from "../../../shared/website";
import { useWebsiteValues } from "@/lib/useWebsiteValues";

export function WebsiteText({ text }: { text: string }) {
  const values = useWebsiteValues(/\{[a-z_]+\}/.test(text));
  return <>{fillWebsiteValues(text, values)}</>;
}
