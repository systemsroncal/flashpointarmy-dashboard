"use client";

import { FONT, HOME_SCALE_SX, f, u } from "@/components/dashboard/home/home-scale";
import { HomePostsColumn } from "@/components/dashboard/home/HomePostsColumn";
import { HomeRightColumn } from "@/components/dashboard/home/HomeRightColumn";
import { HomeCards, IpadPromo } from "@/components/dashboard/home/HomeTopSection";
import { MobilizeToastProvider } from "@/components/mobilize/MobilizeToastProvider";
import type { DashboardHomeData } from "@/lib/dashboard/load-dashboard-home";
import { Box, Typography } from "@mui/material";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { useEffect, useState } from "react";

const light = createTheme({
  palette: {
    mode: "light",
    text: { primary: "#111827", secondary: "#4b5563" },
    background: { paper: "#ffffff", default: "#f9fafb" },
  },
  typography: { fontFamily: FONT.inter },
});

export function DashboardLanding({ data, fontClass }: { data: DashboardHomeData; fontClass: string }) {
  // The server greets in Central Time; the browser then corrects it to the member's own hour.
  const [greeting, setGreeting] = useState(data.greeting);
  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
  }, []);

  return (
    <ThemeProvider theme={light}>
      <MobilizeToastProvider>
        <Box
          className={fontClass}
          sx={{ containerType: "inline-size", width: "100%", maxWidth: 1534, mx: "auto", color: "#111827", fontFamily: FONT.inter }}
        >
          <Box sx={{ ...HOME_SCALE_SX, display: "flex", flexDirection: "column", gap: { xs: "18px", lg: u(30) }, pt: { xs: 0, md: u(20) } }}>
            <Box>
              <Typography component="h1" sx={{ fontWeight: 700, fontSize: f(37.8, 25), lineHeight: 1.2, color: "#111827" }}>
                {greeting}, {data.firstName}! 👋
              </Typography>
              <Typography sx={{ mt: "6px", fontSize: f(20.2, 15), color: "#4b5563" }}>
                America is moving. Here&apos;s what&apos;s happening today.
              </Typography>
            </Box>
            <IpadPromo />
            <HomeCards data={data} />
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1072fr) minmax(0, 447fr)" },
                gap: { xs: "24px", lg: u(15) },
                alignItems: "start",
              }}
            >
              <HomePostsColumn data={data} />
              <HomeRightColumn data={data} />
            </Box>
          </Box>
        </Box>
      </MobilizeToastProvider>
    </ThemeProvider>
  );
}
