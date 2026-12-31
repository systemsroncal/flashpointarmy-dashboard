"use client";

import { f, u } from "@/components/dashboard/home/home-scale";
import { UsaChapterActivityMap } from "@/components/dashboard/national-overview/UsaChapterActivityMap";
import {
  aggregateReferenceLeaderMemberByState,
  type CitiesDonorsJson,
  type ReferenceStateSplit,
} from "@/lib/donors/aggregate-donors-by-state";
import type { HomeMapData } from "@/lib/dashboard/load-dashboard-home";
import { Box, Typography } from "@mui/material";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

const LEGEND = [
  ["#17cf17", "Active Chapters"],
  ["#f18f0e", "Launching Soon"],
  ["#676767", "Interest Growing"],
] as const;

export function HomeMiniMap({ map }: { map: HomeMapData | null }) {
  const [reference, setReference] = useState<Map<string, ReferenceStateSplit>>(new Map());
  const [stateCode, setStateCode] = useState<string | null>(null);
  const countMap = useMemo(
    () => new Map(Object.entries(map?.states ?? {}).map(([code, state]) => [code, state.churches])),
    [map]
  );

  useEffect(() => {
    let cancelled = false;
    fetch("/backgrounds/cities_donors.json", { cache: "force-cache" })
      .then((res) => (res.ok ? (res.json() as Promise<CitiesDonorsJson>) : null))
      .then((json) => {
        if (json && !cancelled) setReference(aggregateReferenceLeaderMemberByState(json));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const split = stateCode ? reference.get(stateCode) : undefined;
  const state = stateCode ? map?.states[stateCode] : undefined;
  const rows: [string, number | string][] = [
    ["Churches", state?.churches ?? 0],
    ["Registered Members", (split?.leaders ?? 0) + (split?.members ?? 0)],
    ["Upcoming Events", map?.upcomingEvents ?? "—"],
  ];

  return (
    <Box sx={{ bgcolor: "#000", color: "#fff", borderRadius: u(15), p: `${u(22)} ${u(20)}`, overflow: "hidden" }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 1 }}>
        <Typography component="h2" sx={{ fontWeight: 700, fontSize: f(20, 16) }}>Live members churches</Typography>
        <Box component={Link} href="/dashboard" sx={{ color: "#fc0", fontSize: f(14, 12), fontWeight: 500, whiteSpace: "nowrap" }}>
          Full map
        </Box>
      </Box>
      <Box sx={{ my: u(10) }}>
        <UsaChapterActivityMap
          compact
          chapterCountByState={countMap}
          referenceSplitByState={reference}
          selectedStateCode={stateCode}
          popupOpen={stateCode !== null}
          onSelectState={setStateCode}
          onClosePopup={() => setStateCode(null)}
        >
          {map ? (
            <Box>
              {rows.map(([label, value]) => (
                <Box key={label} sx={{ display: "flex", justifyContent: "space-between", py: 0.85, fontWeight: 600 }}>
                  <span>{label}</span>
                  <span>{value}</span>
                </Box>
              ))}
              <Typography sx={{ mt: 1.5, fontSize: "0.9rem" }}>Newest Church: {state?.newestName ?? "—"}</Typography>
              <Typography sx={{ fontSize: "0.9rem" }}>City: {state?.newestCity ?? "—"}</Typography>
            </Box>
          ) : (
            <Typography sx={{ fontSize: "0.95rem" }}>
              Could not load the churches. Refresh the page to try again.
            </Typography>
          )}
        </UsaChapterActivityMap>
      </Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: `4px ${u(16)}` }}>
        {LEGEND.map(([color, label]) => (
          <Box key={label} sx={{ display: "flex", alignItems: "center", gap: "6px", fontSize: f(14.4) }}>
            <Box sx={{ width: 9, height: 9, borderRadius: "50%", bgcolor: color }} />
            {label}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
