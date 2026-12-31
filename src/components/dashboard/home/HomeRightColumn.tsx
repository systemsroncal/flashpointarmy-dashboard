"use client";

import { FONT, f, u } from "@/components/dashboard/home/home-scale";
import { HomeMiniMap } from "@/components/dashboard/home/HomeMiniMap";
import { InviteFriendsBanner } from "@/components/dashboard/national-overview/InviteFriendsBanner";
import type { DashboardHomeData } from "@/lib/dashboard/load-dashboard-home";
import { publicAssetSrc } from "@/lib/media/public-asset-url";
import { Avatar, Box, Typography } from "@mui/material";
import Link from "next/link";

const panelSx = {
  bgcolor: "#fff",
  border: "1px solid #e5e7eb",
  borderRadius: u(15),
  p: u(24),
} as const;
const headingSx = { fontWeight: 700, fontSize: f(20.2, 16), color: "#111827" } as const;
const linkSx = { color: "#2563eb", fontWeight: 500, textDecoration: "none", "&:hover": { textDecoration: "underline" } } as const;

export function HomeRightColumn({ data }: { data: DashboardHomeData }) {
  const latest = data.news[0] ?? null;
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: u(19), minWidth: 0 }}>
      <Box
        component={Link}
        href={latest ? `/news/${latest.slug}` : "/dashboard/news"}
        sx={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          alignItems: "flex-start",
          minHeight: u(251),
          p: u(22),
          borderRadius: u(17),
          overflow: "hidden",
          bgcolor: "#111",
          color: "#fff",
          textDecoration: "none",
        }}
      >
        {latest?.imageUrl ? (
          <Box component="img" src={latest.imageUrl} alt="" sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        ) : null}
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(270deg, transparent 44%, rgba(0,0,0,.41) 80%), linear-gradient(180deg, transparent, #000)",
          }}
        />
        <Typography sx={{ position: "relative", fontFamily: FONT.roboto, fontWeight: 500, fontSize: f(14.2) }}>LATEST NEWS</Typography>
        <Typography
          sx={{
            position: "relative",
            mt: "4px",
            fontFamily: FONT.serif,
            fontWeight: 900,
            fontSize: f(20.6, 16),
            lineHeight: 1.21,
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {latest?.title ?? "No news is available yet"}
        </Typography>
        <Box sx={{ position: "relative", mt: u(12), px: u(16), py: u(6), borderRadius: 99, bgcolor: "#fe8c10", color: "#000", fontFamily: FONT.poppins, fontWeight: 500, fontSize: f(14, 12) }}>
          {latest ? "Read More" : "Go to News"}
        </Box>
      </Box>

      <Box component="section" sx={panelSx}>
        <Typography component="h2" sx={{ ...headingSx, mb: u(16) }}>Upcoming Life Group Events</Typography>
        {data.upcomingEvents.length === 0 ? (
          <Typography sx={{ color: "#6b7280", fontSize: f(15.1, 13) }}>No upcoming events.</Typography>
        ) : null}
        {data.upcomingEvents.map((event, index) => (
          <Box
            key={event.id}
            sx={{
              display: "flex",
              gap: u(14),
              alignItems: "center",
              mb: u(12),
              p: `${u(11)} ${u(12)}`,
              border: `1px solid ${index === 0 ? "#606060" : "transparent"}`,
              borderRadius: u(11),
              color: "#111827",
            }}
          >
            <Box sx={{ width: u(80), height: u(86), flexShrink: 0, display: "grid", placeContent: "center", textAlign: "center", bgcolor: "#f9fafb", border: "1px solid #f3f4f6", borderRadius: u(10) }}>
              <Typography sx={{ fontWeight: 700, fontSize: f(15.9, 12), color: "#ef4444", lineHeight: 1.2 }}>{event.month}</Typography>
              <Typography sx={{ fontWeight: 700, fontSize: f(23.9, 18), lineHeight: 1.2 }}>{event.day}</Typography>
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap title={event.title} sx={{ fontWeight: 700, fontSize: f(17.7, 14) }}>{event.title}</Typography>
              <Typography sx={{ color: "#6b7280", fontSize: f(15.1, 12) }}>{event.dateLine}</Typography>
              {event.groupName ? (
                <Typography noWrap title={event.groupName} sx={{ color: "#6b7280", fontSize: f(14, 12) }}>{event.groupName}</Typography>
              ) : null}
            </Box>
          </Box>
        ))}
        <Box component={Link} href="/dashboard/mobilize/activities" sx={{ ...linkSx, display: "block", mt: u(12), textAlign: "center", fontSize: f(17.7, 14) }}>
          View all events
        </Box>
      </Box>

      <Box sx={{ borderRadius: u(12), overflow: "hidden", "& > div": { mb: 0 } }}>
        <InviteFriendsBanner />
      </Box>

      <HomeMiniMap map={data.map} />

      <Box component="section" sx={panelSx}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", mb: u(20) }}>
          <Typography component="h2" sx={headingSx}>Community Activity</Typography>
          <Box component={Link} href="/dashboard" sx={{ ...linkSx, fontSize: f(17.7, 13) }}>View all</Box>
        </Box>
        {data.activity.length === 0 ? (
          <Typography sx={{ color: "#6b7280", fontSize: f(15.1, 13) }}>No activity in the last 48 hours.</Typography>
        ) : null}
        <Box sx={{ display: "flex", flexDirection: "column", gap: u(20) }}>
          {data.activity.map((row) => (
            <Box key={row.id} sx={{ display: "flex", alignItems: "center", gap: u(12) }}>
              <Avatar src={row.avatarUrl ? publicAssetSrc(row.avatarUrl) : undefined} alt="" sx={{ width: 30, height: 30, fontSize: 13, bgcolor: "#374151", color: "#fff" }}>
                {(row.name ?? "F").charAt(0).toUpperCase()}
              </Avatar>
              <Typography sx={{ flex: 1, minWidth: 0, fontSize: f(14.7, 12.5), lineHeight: 1.35, fontWeight: 500, color: "#6b7280", overflowWrap: "anywhere" }}>
                {row.name ? <Box component="span" sx={{ fontWeight: 600, color: "#111827" }}>{row.name} </Box> : null}
                {row.action}
              </Typography>
              <Box component="span" sx={{ flexShrink: 0, fontSize: f(13), color: "#6b7280" }}>{row.ago}</Box>
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}
