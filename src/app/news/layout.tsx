import { Box } from "@mui/material";
import type { ReactNode } from "react";

export default function NewsLayout({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "#0b1220", color: "common.white" }}>
      {children}
    </Box>
  );
}
