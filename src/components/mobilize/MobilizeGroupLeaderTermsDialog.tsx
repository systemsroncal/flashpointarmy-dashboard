"use client";

import { MobilizeDialog } from "@/components/mobilize/MobilizeDialog";
import {
  MOBILIZE_GROUP_LEADER_TERMS_CONFIRM_LABEL,
  MOBILIZE_GROUP_LEADER_TERMS_SECTION_ACCEPT_LABEL,
  MOBILIZE_GROUP_LEADER_TERMS_SECTIONS,
  MOBILIZE_GROUP_LEADER_TERMS_TITLE,
  MOBILIZE_GROUP_LEADER_TERMS_VERSION,
} from "@/lib/mobilize/group-leader-terms";
import { flashpointYellow } from "@/theme/tokens";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  List,
  ListItem,
  ListItemText,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useState, type ChangeEvent } from "react";

export type LeaderTermsPendingGroup = { group_id: string; group_name: string };

type Props = {
  open: boolean;
  pending: LeaderTermsPendingGroup[];
  /** Superadmin preview: same popup, nothing is saved. */
  preview?: boolean;
  onClose?: () => void;
  onAccepted?: () => void;
};

export function MobilizeGroupLeaderTermsDialog({
  open,
  pending,
  preview = false,
  onClose,
  onAccepted,
}: Props) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [confirmedAll, setConfirmedAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setChecked({});
    setConfirmedAll(false);
    setError(null);
  }, [open]);

  const sectionsAccepted = useMemo(
    () => MOBILIZE_GROUP_LEADER_TERMS_SECTIONS.every((section) => checked[section.id]),
    [checked]
  );
  const canAccept = sectionsAccepted && confirmedAll;

  async function accept() {
    if (!canAccept) return;
    if (preview) {
      onClose?.();
      return;
    }
    if (!pending.length) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/mobilize/leader-terms/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group_ids: pending.map((p) => p.group_id),
          terms_version: MOBILIZE_GROUP_LEADER_TERMS_VERSION,
          section_ids: MOBILIZE_GROUP_LEADER_TERMS_SECTIONS.map((section) => section.id),
          confirmed_all: true,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not save your acceptance.");
      setChecked({});
      setConfirmedAll(false);
      onAccepted?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your acceptance.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <MobilizeDialog
      open={open}
      maxWidth="md"
      fullWidth
      disableEscapeKeyDown={!preview}
      onClose={(_, reason) => {
        if (!preview) return;
        if (reason === "backdropClick" || reason === "escapeKeyDown") onClose?.();
      }}
      sx={{ "& .MuiDialog-paper": { bgcolor: "#fff", color: "#111" } }}
    >
      <DialogTitle sx={{ fontWeight: 800, color: "#111", pr: preview ? 2 : undefined }}>
        {MOBILIZE_GROUP_LEADER_TERMS_TITLE}
        {preview ? (
          <Typography variant="body2" sx={{ fontWeight: 500, color: "#3d4148", mt: 0.5 }}>
            Preview only. Checking boxes here does not record an acceptance.
          </Typography>
        ) : null}
      </DialogTitle>
      <DialogContent dividers sx={{ color: "#111", overflowX: "hidden" }}>
        <Box>
          {preview ? (
            <Typography variant="body2" sx={{ mb: 1.5, color: "#111" }}>
              This is the agreement a newly assigned group leader must accept before continuing.
            </Typography>
          ) : pending.length > 1 ? (
            <Typography variant="body2" sx={{ mb: 1.5, color: "#111" }}>
              You have been promoted to leader in the following groups. Read each section and accept it
              before you continue.
            </Typography>
          ) : pending.length === 1 ? (
            <Typography variant="body2" sx={{ mb: 1.5, color: "#111" }}>
              You have been promoted to leader in <strong>{pending[0]?.group_name ?? "this group"}</strong>.
              Read each section and accept it before you continue.
            </Typography>
          ) : null}
          {!preview && pending.length > 1 ? (
            <List dense sx={{ mb: 1.5, bgcolor: "#f4f5f7", borderRadius: 1 }}>
              {pending.map((g) => (
                <ListItem key={g.group_id} disableGutters sx={{ py: 0.25, px: 1.5 }}>
                  <ListItemText
                    primary={g.group_name}
                    primaryTypographyProps={{ variant: "body2", fontWeight: 600, color: "#111" }}
                  />
                </ListItem>
              ))}
            </List>
          ) : null}
          <Typography variant="subtitle2" sx={{ mb: 1.5, color: "#111" }}>
            Leader Data Access &amp; Member Communication Agreement
          </Typography>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {MOBILIZE_GROUP_LEADER_TERMS_SECTIONS.map((section) => (
              <Box
                key={section.id}
                sx={{ border: "1px solid rgba(0,0,0,0.12)", borderRadius: 1, p: 1.5 }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: "#111", mb: 1 }}>
                  {section.title}
                </Typography>
                {section.blocks.map((block, index) =>
                  block.type === "p" ? (
                    <Typography
                      key={`${section.id}-p-${index}`}
                      variant="body2"
                      sx={{ color: "#1a1a1a", lineHeight: 1.55, mb: 1 }}
                    >
                      {block.text}
                    </Typography>
                  ) : (
                    <Box
                      key={`${section.id}-ul-${index}`}
                      component="ul"
                      sx={{ m: 0, mb: 1, pl: 2.5, color: "#1a1a1a" }}
                    >
                      {block.items.map((item) => (
                        <Typography key={item} component="li" variant="body2" sx={{ lineHeight: 1.5, mb: 0.35 }}>
                          {item}
                        </Typography>
                      ))}
                    </Box>
                  )
                )}
                <FormControlLabel
                  sx={{ ml: 0, alignItems: "center" }}
                  control={
                    <Checkbox
                      checked={Boolean(checked[section.id])}
                      onChange={(e) =>
                        setChecked((prev) => ({ ...prev, [section.id]: e.target.checked }))
                      }
                      disabled={busy}
                      sx={{ color: "#111", "&.Mui-checked": { color: "#111" } }}
                    />
                  }
                  label={
                    <Typography variant="body2" sx={{ color: "#111" }}>
                      {MOBILIZE_GROUP_LEADER_TERMS_SECTION_ACCEPT_LABEL}
                    </Typography>
                  }
                />
              </Box>
            ))}
          </Box>
          <Box
            component="label"
            sx={{
              mt: 2,
              mb: 1,
              display: "flex",
              alignItems: "flex-start",
              gap: 1.5,
              p: 1.5,
              border: "2px solid #111",
              borderRadius: 1,
              bgcolor: "#fff",
              cursor: busy ? "default" : "pointer",
            }}
          >
            <Box
              component="input"
              type="checkbox"
              checked={confirmedAll}
              disabled={busy}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setConfirmedAll(e.target.checked)}
              aria-label={MOBILIZE_GROUP_LEADER_TERMS_CONFIRM_LABEL}
              sx={{
                appearance: "auto",
                WebkitAppearance: "checkbox",
                width: 22,
                height: 22,
                minWidth: 22,
                minHeight: 22,
                m: 0,
                mt: "1px",
                flexShrink: 0,
                accentColor: "#111",
                cursor: busy ? "default" : "pointer",
              }}
            />
            <Typography variant="body2" sx={{ color: "#111", fontWeight: 700, lineHeight: 1.45 }}>
              {MOBILIZE_GROUP_LEADER_TERMS_CONFIRM_LABEL}
            </Typography>
          </Box>
          {error ? (
            <Alert severity="error" sx={{ mt: 1.5 }}>
              {error}
            </Alert>
          ) : null}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1.5, gap: 1 }}>
        {preview ? (
          <Button
            variant="text"
            onClick={() => onClose?.()}
            sx={{ textTransform: "none", fontWeight: 700, color: "#111" }}
          >
            Close
          </Button>
        ) : null}
        <Button
          variant="contained"
          disabled={!canAccept || busy}
          onClick={() => void accept()}
          sx={{
            textTransform: "none",
            fontWeight: 700,
            bgcolor: flashpointYellow,
            color: "#000",
            "&:hover": { bgcolor: "#e6c200", color: "#000" },
            "&.Mui-disabled": { bgcolor: "#e6e6e6", color: "#6b6b6b" },
          }}
        >
          {busy ? <CircularProgress size={22} sx={{ color: "#000" }} /> : "I agree and continue"}
        </Button>
      </DialogActions>
    </MobilizeDialog>
  );
}
