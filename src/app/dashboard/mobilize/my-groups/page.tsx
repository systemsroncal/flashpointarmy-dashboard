"use client";

import { useEffect, useState } from "react";
import { SOCIAL_HUB_LIGHT_BG } from "@/lib/mobilize/social/social-hub-surface";
import { mobilizePanelTheme } from "@/theme/mobilize-content-theme";
import { Box, ThemeProvider, Typography } from "@mui/material";
import type { MobilizeBrowseGroupRow } from "@/components/mobilize/MobilizeGroupsBrowseTable";
import MobilizeGroupCardList from "@/components/mobilize/MobilizeGroupCardList";
import type { MobilizeGroupLeaderBrief } from "@/lib/mobilize/enrich-groups-browse";
import { useMobilizeToast } from "@/components/mobilize/MobilizeToastProvider";
import {
  dashboardLightPageIntroSx,
  dashboardMobileHiddenPageTitleSx,
} from "@/lib/dashboard/dashboard-light-page-sx";
import { mobilizeMobilePageRootSx } from "@/lib/mobilize/mobilize-ui-surface";

export default function MyGroupsPage() {
  const toast = useMobilizeToast();
  const [rows, setRows] = useState<MobilizeBrowseGroupRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/mobilize/my-groups");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load.");
      const list = (json.groups ?? []) as Record<string, unknown>[];
      setRows(
        list.map((g) => ({
          id: String(g.id),
          name: String(g.name ?? ""),
          group_type: String(g.group_type ?? ""),
          visibility: String(g.visibility ?? "public"),
          address: (g.address as string | null) ?? null,
          latitude: (g.latitude as number | null) ?? null,
          longitude: (g.longitude as number | null) ?? null,
          parent_group_id: (g.parent_group_id as string | null) ?? null,
          cover_image_url: (g.cover_image_url as string | null) ?? null,
          member_count: typeof g.member_count === "number" ? g.member_count : Number(g.member_count) || 0,
          leader_names: Array.isArray(g.leader_names) ? (g.leader_names as string[]) : [],
          leaders: Array.isArray(g.leaders) ? (g.leaders as MobilizeGroupLeaderBrief[]) : [],
          upcoming_activity_count:
            typeof g.upcoming_activity_count === "number"
              ? g.upcoming_activity_count
              : Number(g.upcoming_activity_count) || 0,
          my_membership_status:
            (g.my_membership_status as string | null) ??
            (g.membership as { membership_status?: string } | undefined)?.membership_status ??
            null,
        }))
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "Error", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial fetch only
  }, []);

  return (
    // Same light chrome as the group profile: gray container, dark type, white cards.
    <ThemeProvider theme={mobilizePanelTheme}>
      <Box
        sx={mobilizeMobilePageRootSx({
          bgcolor: SOCIAL_HUB_LIGHT_BG,
          color: "text.primary",
          borderRadius: { xs: 0, sm: 2 },
          border: { xs: "none", sm: "1px solid rgba(0,0,0,0.06)" },
          p: { xs: 0, sm: 2, md: 2.5 },
          pt: { sm: 2, md: 2.5 },
          pb: { xs: 3, sm: 4 },
          boxSizing: "border-box",
          width: "100%",
          flex: "1 1 auto",
          minHeight: 0,
          height: "auto",
          maxHeight: "calc(100dvh - 7rem)",
          overflowY: "auto",
          overflowX: "hidden",
        })}
      >
        <Box
          sx={{
            // Same reading width as the home feed and profile columns. No fixed
            // height here: the list grows and the page owns the scroll.
            width: "100%",
            maxWidth: 685,
            mx: "auto",
            px: { xs: 2, sm: 0 },
            boxSizing: "border-box",
          }}
        >
          <Typography
            variant="h4"
            fontWeight={700}
            gutterBottom
            sx={dashboardMobileHiddenPageTitleSx}
          >
            My Groups
          </Typography>
          <Typography variant="body2" sx={dashboardLightPageIntroSx}>
            Groups you belong to or lead. Open a group to view feed, events, and members.
          </Typography>
          <MobilizeGroupCardList
            groups={rows}
            loading={loading}
            emptyMessage="You are not in any Mobilize group yet."
            onJoined={() => void load()}
          />
        </Box>
      </Box>
    </ThemeProvider>
  );
}
