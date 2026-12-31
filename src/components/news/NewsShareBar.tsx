"use client";

import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import FacebookIcon from "@mui/icons-material/Facebook";
import LinkedInIcon from "@mui/icons-material/LinkedIn";
import TelegramIcon from "@mui/icons-material/Telegram";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import XIcon from "@mui/icons-material/X";
import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import { useState, type ReactNode } from "react";

type Network = "facebook" | "x" | "whatsapp" | "linkedin" | "telegram" | "email" | "copy";

function shareHref(network: Network, url: string, text: string): string {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(text);
  const full = encodeURIComponent(`${text}\n\n${url}`);
  if (network === "facebook") return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
  if (network === "x") return `https://twitter.com/intent/tweet?url=${u}&text=${t}`;
  if (network === "whatsapp") return `https://wa.me/?text=${full}`;
  if (network === "linkedin") return `https://www.linkedin.com/sharing/share-offsite/?url=${u}`;
  if (network === "telegram") return `https://t.me/share/url?url=${u}&text=${t}`;
  if (network === "email") return `mailto:?subject=${t}&body=${full}`;
  return url;
}

const BUTTONS: { network: Network; label: string; icon: ReactNode }[] = [
  { network: "facebook", label: "Facebook", icon: <FacebookIcon /> },
  { network: "x", label: "X", icon: <XIcon /> },
  { network: "whatsapp", label: "WhatsApp", icon: <WhatsAppIcon /> },
  { network: "linkedin", label: "LinkedIn", icon: <LinkedInIcon /> },
  { network: "telegram", label: "Telegram", icon: <TelegramIcon /> },
  { network: "email", label: "Email", icon: <EmailOutlinedIcon /> },
  { network: "copy", label: "Copy link", icon: <ContentCopyIcon /> },
];

export function NewsShareBar({
  slug,
  canonicalUrl,
  shareText,
}: {
  slug: string;
  canonicalUrl: string;
  shareText: string;
}) {
  const [message, setMessage] = useState<string | null>(null);

  async function record(network: Network) {
    const response = await fetch("/api/news/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ slug, network }),
    });
    const data = (await response.json().catch(() => null)) as
      | { awarded?: boolean; reason?: string; points?: number; total?: number; error?: string }
      | null;
    if (!response.ok) {
      setMessage(data?.error || "Could not record this share.");
      return;
    }
    if (data?.awarded) {
      setMessage(`You earned ${data.points} points. Total: ${data.total}.`);
      return;
    }
    if (data?.reason === "already_awarded") {
      setMessage("You already earned points for sharing this story on that network.");
      return;
    }
    if (data?.reason === "daily_limit") {
      setMessage("You reached today's point limit.");
      return;
    }
    setMessage("Share recorded.");
  }

  async function onShare(network: Network) {
    if (!canonicalUrl.startsWith("https://fptn.com/news/")) {
      setMessage("This story cannot be shared.");
      return;
    }
    if (network === "copy") {
      try {
        await navigator.clipboard.writeText(canonicalUrl);
      } catch {
        setMessage("Could not copy the link.");
        return;
      }
    } else {
      window.open(shareHref(network, canonicalUrl, shareText), "_blank", "noopener,noreferrer");
    }
    await record(network);
  }

  return (
    <Box sx={{ mt: 3 }}>
      <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>
        Share
      </Typography>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
        {BUTTONS.map((button) => (
          <Button
            key={button.network}
            variant="outlined"
            size="small"
            startIcon={button.icon}
            onClick={() => void onShare(button.network)}
            data-share-network={button.network}
            data-share-url={canonicalUrl}
          >
            {button.label}
          </Button>
        ))}
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
        Shares use the original FlashPoint Network link.
      </Typography>
      {message ? (
        <Alert severity="info" sx={{ mt: 1.5 }}>
          {message}
        </Alert>
      ) : null}
    </Box>
  );
}
