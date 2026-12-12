import { useEffect, useState } from "react";
import { isNewDrop, NEW_DROP_WINDOW_MS } from "../../../shared/newDrop";

export function useNewDropBadge(firstRecordedAt: number): boolean {
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    let timer: number | undefined;
    function refresh() {
      window.clearTimeout(timer);
      const now = Date.now();
      setClock(now);
      if (isNewDrop(firstRecordedAt, now)) {
        timer = window.setTimeout(refresh, firstRecordedAt + NEW_DROP_WINDOW_MS - now);
        return;
      }
      document.removeEventListener("visibilitychange", refresh);
    }
    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [firstRecordedAt]);
  return isNewDrop(firstRecordedAt, clock);
}
