"use client";

import type { ReactionType } from "@/lib/mobilize/social/reaction-summary";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import FavoriteIcon from "@mui/icons-material/Favorite";
import ThumbUpAltOutlinedIcon from "@mui/icons-material/ThumbUpAltOutlined";
import ThumbUpIcon from "@mui/icons-material/ThumbUp";
import { Box, IconButton, Typography } from "@mui/material";

type ReactionCounts = {
  like: number;
  love: number;
  total: number;
  viewer_reaction: ReactionType | null;
};

type Props = {
  reactions: ReactionCounts;
  commentCount: number;
  onToggleLike: () => void;
  onToggleLove: () => void;
  onToggleComments?: () => void;
  commentsOpen?: boolean;
  /** Desktop: comment control is display-only (comments stay open). */
  commentToggleDisabled?: boolean;
  disabled?: boolean;
  tone?: "light" | "dark";
  /** When true, omits outer border/margin (parent provides footer row). */
  embedded?: boolean;
  /** Dashboard home: filled colour icons with the count always visible. */
  appearance?: "default" | "home";
};

export function MobilizeSocialReactionBar({
  reactions,
  commentCount,
  onToggleLike,
  onToggleLove,
  onToggleComments,
  commentsOpen,
  commentToggleDisabled = false,
  disabled,
  tone = "light",
  embedded = false,
  appearance = "default",
}: Props) {
  const isDark = tone === "dark";
  const muted = isDark ? "#8b98a5" : "rgba(0,0,0,0.55)";
  const accent = isDark ? "#6eb5ff" : "#1877f2";
  const liked = reactions.viewer_reaction === "like";
  const loved = reactions.viewer_reaction === "love";

  if (appearance === "home") {
    const items = [
      { key: "like", label: "Like", icon: "/home/like.svg", w: 20, h: 20, count: reactions.like, active: liked, onClick: onToggleLike },
      { key: "love", label: "Love", icon: "/home/love.svg", w: 21, h: 17, count: reactions.love, active: loved, onClick: onToggleLove },
      { key: "comments", label: "Comments", icon: "/home/comment.svg", w: 18, h: 16, count: commentCount, active: false, onClick: onToggleComments },
    ];
    return (
      <Box sx={{ display: "flex", alignItems: "center", gap: { xs: "14px", sm: "22px" } }}>
        {items.map((item) => (
          <Box
            key={item.key}
            component="button"
            type="button"
            disabled={disabled}
            onClick={item.onClick}
            aria-label={`${item.label} (${item.count})`}
            aria-pressed={item.key === "comments" ? undefined : item.active}
            aria-expanded={item.key === "comments" ? commentsOpen : undefined}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              p: 0,
              minHeight: 28,
              border: "none",
              bgcolor: "transparent",
              cursor: "pointer",
              font: "inherit",
              fontSize: "0.95rem",
              fontWeight: item.active ? 700 : 400,
              color: item.active ? "#111827" : "#6b7280",
              "&:hover": { color: "#111827" },
              "&:focus-visible": { outline: "2px solid #2563eb", outlineOffset: 2, borderRadius: "4px" },
            }}
          >
            <Box component="img" src={item.icon} alt="" sx={{ width: item.w, height: item.h, display: "block" }} />
            {item.count}
          </Box>
        ))}
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 0.25,
        ...(embedded
          ? {}
          : {
              mt: 1.25,
              pt: 1,
              borderTop: isDark ? "1px solid rgba(255,255,255,0.08)" : "1px solid rgba(0,0,0,0.08)",
            }),
      }}
    >
      <IconButton
        size="small"
        disabled={disabled}
        onClick={onToggleLike}
        aria-label="Like"
        sx={{ color: liked ? accent : muted }}
      >
        {liked ? <ThumbUpIcon fontSize="small" /> : <ThumbUpAltOutlinedIcon fontSize="small" />}
      </IconButton>
      {reactions.like > 0 ? (
        <Typography variant="caption" sx={{ color: muted, mr: 1 }}>
          {reactions.like}
        </Typography>
      ) : null}

      <IconButton
        size="small"
        disabled={disabled}
        onClick={onToggleLove}
        aria-label="Love"
        sx={{ color: loved ? "#ff6b9d" : muted }}
      >
        {loved ? <FavoriteIcon fontSize="small" /> : <FavoriteBorderIcon fontSize="small" />}
      </IconButton>
      {reactions.love > 0 ? (
        <Typography variant="caption" sx={{ color: muted, mr: 1 }}>
          {reactions.love}
        </Typography>
      ) : null}

      <IconButton
        size="small"
        disabled={disabled}
        onClick={commentToggleDisabled ? undefined : onToggleComments}
        aria-label="Comments"
        aria-expanded={commentsOpen}
        aria-disabled={commentToggleDisabled || undefined}
        tabIndex={commentToggleDisabled ? -1 : undefined}
        sx={{
          color: commentsOpen ? accent : muted,
          ml: 0.5,
          opacity: disabled ? undefined : 1,
          ...(commentToggleDisabled
            ? { cursor: "default", pointerEvents: "none" }
            : {}),
        }}
      >
        <ChatBubbleOutlineIcon fontSize="small" />
      </IconButton>
      {commentCount > 0 ? (
        <Typography variant="caption" sx={{ color: muted }}>
          {commentCount}
        </Typography>
      ) : null}
    </Box>
  );
}
