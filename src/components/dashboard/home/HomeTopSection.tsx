"use client";

import { FONT, f, u } from "@/components/dashboard/home/home-scale";
import { ChapterInviteShareDialog } from "@/components/dashboard/national-overview/ChapterInviteShareDialog";
import type { DashboardHomeData } from "@/lib/dashboard/load-dashboard-home";
import { publicAssetSrc } from "@/lib/media/public-asset-url";
import { Box, Button, Dialog, DialogContent, DialogTitle, IconButton, Typography } from "@mui/material";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

const PROMO_DISMISSED_KEY = "fp-home-ipad-promo-dismissed";
const MEMBER_MILESTONES = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];

const promoButtonSx = {
  height: u(57),
  minHeight: 42,
  px: u(18),
  gap: u(12),
  border: "1px solid #fc0",
  borderRadius: u(7.6),
  fontFamily: FONT.inter,
  fontWeight: 600,
  fontSize: f(17.3, 13),
  textTransform: "none",
  whiteSpace: "nowrap",
  flex: { xs: "1 1 100%", sm: "1 1 0", lg: "0 0 auto" },
} as const;

export function IpadPromo() {
  const [visible, setVisible] = useState(true);
  const [installOpen, setInstallOpen] = useState(false);

  useEffect(() => {
    if (window.sessionStorage.getItem(PROMO_DISMISSED_KEY)) setVisible(false);
  }, []);

  if (!visible) return null;
  return (
    <Box
      sx={{
        position: "relative",
        display: "flex",
        flexWrap: { xs: "wrap", lg: "nowrap" },
        alignItems: "center",
        gap: u(20),
        minHeight: u(115),
        px: u(20),
        pr: { xs: u(20), lg: u(52) },
        py: { xs: "14px", lg: 0 },
        borderRadius: u(14),
        background: "linear-gradient(90deg, #180a32, #662a9e)",
        color: "#fff",
      }}
    >
      <Box
        sx={{
          position: "relative",
          width: u(152),
          height: u(108),
          flexShrink: 0,
          overflow: "hidden",
          filter: "drop-shadow(0 0 4px #fff9e2) drop-shadow(0 0 12px #fc0)",
        }}
      >
        <Box
          component="img"
          src="/home/ipad.webp"
          alt=""
          sx={{ position: "absolute", height: "196.73%", width: "141.24%", left: "-20.03%", top: "-22.13%", maxWidth: "none" }}
        />
      </Box>
      <Box sx={{ flex: 1, minWidth: { xs: "55%", lg: 0 }, pr: { xs: 2, lg: 0 } }}>
        <Typography sx={{ fontFamily: FONT.roboto, fontStyle: "italic", fontWeight: 700, fontSize: f(29, 19), lineHeight: 1.2 }}>
          🎁 Win an iPad Air 2026
        </Typography>
        <Typography sx={{ mt: "4px", fontFamily: FONT.roboto, fontSize: f(16.7, 13), lineHeight: 1.35 }}>
          Share five (5) 🔥 news on your social media every day. Earn points, and win an iPad Air 2026.
        </Typography>
      </Box>
      <Button
        component={Link}
        href="/dashboard/news"
        sx={{
          ...promoButtonSx,
          color: "#000",
          background: "linear-gradient(90deg, #ff7e02, #ffcc36)",
          "&:hover": { background: "linear-gradient(90deg, #f07400, #ffc21a)" },
        }}
      >
        <Box component="img" src="/home/coins.webp" alt="" sx={{ width: u(38), height: u(31), objectFit: "contain" }} />
        Start earning points
      </Button>
      <Button
        onClick={() => setInstallOpen(true)}
        sx={{
          ...promoButtonSx,
          color: "#fff",
          background: "linear-gradient(90deg, #523188, #683bb0)",
          "&:hover": { background: "linear-gradient(90deg, #5c3798, #7443c2)" },
        }}
      >
        <Box component="img" src="/home/apple.svg" alt="" sx={{ height: u(26) }} />
        <Box component="img" src="/home/android.svg" alt="" sx={{ height: u(26) }} />
        Install our app
      </Button>
      <IconButton
        aria-label="Dismiss"
        onClick={() => {
          window.sessionStorage.setItem(PROMO_DISMISSED_KEY, "1");
          setVisible(false);
        }}
        sx={{ position: "absolute", top: "4px", right: "4px", p: "6px" }}
      >
        <Box component="img" src="/home/close.svg" alt="" sx={{ width: 18, height: 18 }} />
      </IconButton>

      <Dialog open={installOpen} onClose={() => setInstallOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Install FlashPoint Army</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontWeight: 700 }}>iPhone or iPad (Safari)</Typography>
          <Typography sx={{ mb: 2, color: "#4b5563" }}>
            Tap Share, then “Add to Home Screen”, then Add.
          </Typography>
          <Typography sx={{ fontWeight: 700 }}>Android (Chrome)</Typography>
          <Typography sx={{ mb: 2, color: "#4b5563" }}>
            Open the ⋮ menu, then tap “Add to Home screen”.
          </Typography>
          <Button fullWidth variant="contained" onClick={() => setInstallOpen(false)}>
            Got it
          </Button>
        </DialogContent>
      </Dialog>
    </Box>
  );
}

function Track({ percent, track, fill, label }: { percent: number; track: string; fill: string; label: string }) {
  const value = Math.max(0, Math.min(100, percent));
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: u(10) }}>
      <Box
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        sx={{ flex: 1, height: u(10.5), borderRadius: 99, bgcolor: track, overflow: "hidden" }}
      >
        <Box sx={{ width: `${value}%`, height: "100%", borderRadius: 99, bgcolor: fill }} />
      </Box>
      <Box component="span" sx={{ fontSize: f(11.35), fontWeight: 600 }}>{value}%</Box>
    </Box>
  );
}

function StatCard({
  area,
  href,
  background,
  children,
}: {
  area: string;
  href: string;
  background: string;
  children: ReactNode;
}) {
  return (
    <Box
      component={Link}
      href={href}
      sx={{
        gridArea: area,
        position: "relative",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        minHeight: u(202),
        p: `${u(22)} ${u(24)}`,
        borderRadius: u(15),
        background,
        color: "#fff",
        textDecoration: "none",
        "&:focus-visible": { outline: "3px solid #2563eb", outlineOffset: 2 },
      }}
    >
      {children}
    </Box>
  );
}

export function HomeCards({ data }: { data: DashboardHomeData }) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const { journey, primaryGroup, featuredGathering } = data;
  const members = primaryGroup?.memberCount ?? 0;
  const milestone = MEMBER_MILESTONES.find((value) => value > members) ?? members;
  const groupHref = primaryGroup ? `/dashboard/mobilize/groups/${primaryGroup.id}` : "/dashboard/mobilize/my-groups";
  const eventHref = featuredGathering ? `/dashboard/gatherings/${featuredGathering.id}` : "/dashboard/gatherings";

  return (
    <Box
      sx={{
        display: "grid",
        gap: u(15),
        gridTemplateColumns: {
          xs: "repeat(2, minmax(0, 1fr))",
          lg: "minmax(0,449fr) minmax(0,253fr) minmax(0,257fr) minmax(0,257fr) minmax(0,253fr)",
        },
        gridTemplateAreas: {
          xs: '"rank rank" "group group" "mine prayer" "event event"',
          sm: '"rank rank" "group event" "mine prayer"',
          lg: '"rank group mine prayer event"',
        },
      }}
    >
      <StatCard area="rank" href={journey.href} background="#111">
        <Typography sx={{ fontSize: f(16.4, 13) }}>
          Mission Rank: <b>{journey.rankLabel}</b>
        </Typography>
        <Typography sx={{ mt: u(16), fontSize: f(12.4), color: "#fc0" }}>Step {journey.stepNumber}</Typography>
        <Typography sx={{ fontWeight: 700, fontSize: f(22.5, 17), lineHeight: 1.25 }}>{journey.stepTitle}</Typography>
        <Typography sx={{ mt: u(4), fontSize: f(13.1), color: "#a1a9b9" }}>{journey.stepStatus}</Typography>
        <Box sx={{ mt: "auto", pt: u(12) }}>
          <Track percent={journey.percent} track="#343434" fill="#fc0" label="Journey progress" />
        </Box>
      </StatCard>

      <Box
        sx={{
          gridArea: "group",
          position: "relative",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          minHeight: u(202),
          p: `${u(16)} ${u(20)}`,
          borderRadius: u(11.35),
          bgcolor: "#fc0",
          color: "#2b2b2b",
        }}
      >
        <Box component={Link} href={groupHref} sx={{ color: "inherit", textDecoration: "none" }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: u(8) }}>
            <Box component="img" src="/home/flag.svg" alt="" sx={{ width: u(19.5), height: u(18) }} />
            <Typography sx={{ fontWeight: 700, fontSize: f(11.35), color: "#0555a4", textTransform: "uppercase" }}>
              Your Life Group{primaryGroup?.state ? ` (${primaryGroup.state})` : ""}
            </Typography>
          </Box>
          <Typography noWrap title={primaryGroup?.name} sx={{ mt: u(6), fontWeight: 700, fontSize: f(15.7, 13) }}>
            {primaryGroup?.name ?? "Join a life group"}
          </Typography>
          <Box sx={{ display: "flex", alignItems: "baseline", gap: u(8) }}>
            <Typography component="span" sx={{ fontWeight: 700, fontSize: f(28.4, 21), lineHeight: 1.25 }}>
              {members.toLocaleString("en-US")}
            </Typography>
            <Typography component="span" sx={{ fontSize: f(13.2), color: "#6b5f24" }}>Joined</Typography>
          </Box>
          <Box title={`${members} of ${milestone} members`}>
            <Track
              percent={milestone ? Math.round((members / milestone) * 100) : 0}
              track="#3e3306"
              fill="#fff"
              label={`Progress to ${milestone} members`}
            />
          </Box>
        </Box>
        <Button
          onClick={() => setInviteOpen(true)}
          sx={{
            mt: "auto",
            height: u(43.5),
            minHeight: 34,
            gap: u(8),
            border: "1px solid #000",
            borderRadius: u(7.6),
            color: "#000",
            fontFamily: FONT.inter,
            fontWeight: 600,
            fontSize: f(15.1, 12),
            textTransform: "none",
          }}
        >
          <Box component="img" src="/home/invite.svg" alt="" sx={{ height: u(18) }} />
          Invite Friends
        </Button>
      </Box>

      <StatCard area="mine" href="/dashboard/mobilize/my-groups" background="#d80000">
        <Box sx={{ display: "flex", alignItems: "center", gap: u(10) }}>
          <Box component="img" src="/home/user.svg" alt="" sx={{ height: u(22) }} />
          <Typography sx={{ fontWeight: 700, fontSize: f(15.1, 13) }}>My Groups</Typography>
        </Box>
        <Typography sx={{ mt: u(10), fontWeight: 700, fontSize: f(37.8, 27), lineHeight: 1.2 }}>{data.groupCount}</Typography>
        <Typography sx={{ fontWeight: 600, fontSize: f(16, 12), color: "#fc0" }}>Active</Typography>
        <Box sx={{ mt: "auto", display: "flex", alignItems: "center", gap: u(8), fontWeight: 700, fontSize: f(12.8) }}>
          Go to groups
          <Box component="img" src="/home/arrow.svg" alt="" sx={{ height: u(12) }} />
        </Box>
      </StatCard>

      <StatCard area="prayer" href="/dashboard/mobilize/my-groups" background="linear-gradient(180deg, #22c55e, #105f2d)">
        <Box sx={{ display: "flex", alignItems: "center", gap: u(10) }} title="Prayer requests posted in your groups in the last 72 hours">
          <Box component="img" src="/home/prayer-hands.svg" alt="" sx={{ height: u(22) }} />
          <Typography sx={{ fontWeight: 700, fontSize: f(15.1, 13) }}>Prayer Requests</Typography>
        </Box>
        <Typography sx={{ mt: u(10), fontWeight: 700, fontSize: f(37.8, 27), lineHeight: 1.2 }}>{data.prayerRequests72h}</Typography>
        <Typography sx={{ fontWeight: 600, fontSize: f(16, 12), color: "#d6ecc3" }}>Praying now</Typography>
        <Box component="img" src="/home/trend.svg" alt="" sx={{ mt: "auto", width: "100%", height: u(29), transform: "rotate(-5.15deg)" }} />
      </StatCard>

      <StatCard area="event" href={eventHref} background="#071633">
        <Box
          aria-hidden
          sx={{
            // Layered so the Capitol shows through when the event image is missing.
            backgroundImage: [
              featuredGathering?.imageUrl ? `url("${publicAssetSrc(featuredGathering.imageUrl)}")` : null,
              'url("/home/capitol-1.webp")',
            ]
              .filter(Boolean)
              .join(", "),
            backgroundSize: "cover",
            backgroundPosition: "center",
            position: "absolute",
            top: 0,
            right: 0,
            width: "68%",
            height: "100%",
            maskImage: "linear-gradient(90deg, transparent, rgba(0,0,0,.75) 70%)",
            WebkitMaskImage: "linear-gradient(90deg, transparent, rgba(0,0,0,.75) 70%)",
          }}
        />
        <Box sx={{ position: "relative", display: "flex", flexDirection: "column", flex: 1 }}>
          <Typography
            sx={{
              fontWeight: 700,
              fontSize: f(25.1, 17),
              lineHeight: 1.08,
              textShadow: "0 1px 6px #071633",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {featuredGathering?.title ?? "Upcoming Events"}
          </Typography>
          {featuredGathering ? (
            <Typography sx={{ mt: u(8), fontWeight: 700, fontSize: f(13.2), lineHeight: 1.35, color: "#ff6b6b", textShadow: "0 1px 4px #071633" }}>
              {featuredGathering.dateLine}
              <br />
              {featuredGathering.timeLine}
            </Typography>
          ) : null}
          <Box
            sx={{
              mt: "auto",
              display: "grid",
              placeItems: "center",
              height: u(43.75),
              minHeight: 34,
              border: "1px solid #2563eb",
              borderRadius: u(7.6),
              bgcolor: "#fff",
              color: "#2563eb",
              fontWeight: 600,
              fontSize: f(15.1, 12),
            }}
          >
            {featuredGathering ? "Learn More" : "See Events"}
          </Box>
        </Box>
      </StatCard>

      <ChapterInviteShareDialog open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </Box>
  );
}
