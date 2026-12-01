"use client";

import {
  MobilizeGroupLeaderTermsDialog,
  type LeaderTermsPendingGroup,
} from "@/components/mobilize/MobilizeGroupLeaderTermsDialog";
import { useCallback, useEffect, useState } from "react";

export function MobilizeGroupLeaderTermsGate() {
  const [pending, setPending] = useState<LeaderTermsPendingGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/mobilize/leader-terms/pending");
      const json = (await res.json()) as { pending?: LeaderTermsPendingGroup[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Could not load leader terms.");
      setPending(json.pending ?? []);
      setError(null);
    } catch (e) {
      setPending([]);
      setError(e instanceof Error ? e.message : "Could not load leader terms.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  if (loading || error || pending.length === 0) return null;

  return (
    <MobilizeGroupLeaderTermsDialog
      open
      pending={pending}
      onAccepted={() => void load()}
    />
  );
}
