"use client";

import { MobilizeGroupLeaderTermsDialog } from "@/components/mobilize/MobilizeGroupLeaderTermsDialog";
import {
  Box,
  Button,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { useState, useEffect } from "react";

type AcceptanceRow = {
  id: string;
  user_name: string;
  user_email: string;
  group_name: string;
  terms_version: number;
  accepted_at: string;
};

function formatAcceptedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function MobilizeLeaderTermsAcceptances() {
  const [rows, setRows] = useState<AcceptanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/mobilize/leader-terms/acceptances");
        const json = (await res.json()) as { acceptances?: AcceptanceRow[]; error?: string };
        if (!res.ok) throw new Error(json.error || "Could not load acceptance records.");
        if (!cancelled) setRows(json.acceptances ?? []);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load acceptance records.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 800, color: "#111", mb: 0.5 }}>
        Leader terms acceptances
      </Typography>
      <Typography variant="body2" sx={{ color: "#3d4148", mb: 2 }}>
        Date, time, and terms version recorded when a leader accepted the agreement.
      </Typography>
      <Button
        variant="outlined"
        onClick={() => setPreviewOpen(true)}
        sx={{ mb: 2, textTransform: "none", fontWeight: 700, color: "#111", borderColor: "#111" }}
      >
        Preview terms popup
      </Button>
      <MobilizeGroupLeaderTermsDialog
        open={previewOpen}
        preview
        pending={[]}
        onClose={() => setPreviewOpen(false)}
      />
      {error ? (
        <Typography variant="body2" color="error">
          {error}
        </Typography>
      ) : rows.length === 0 ? (
        <Typography variant="body2" sx={{ color: "#3d4148" }}>
          No acceptances yet.
        </Typography>
      ) : (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>User</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Group</TableCell>
              <TableCell>Version</TableCell>
              <TableCell>Accepted</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell sx={{ color: "#111" }}>{row.user_name}</TableCell>
                <TableCell sx={{ color: "#111" }}>{row.user_email}</TableCell>
                <TableCell sx={{ color: "#111" }}>{row.group_name}</TableCell>
                <TableCell sx={{ color: "#111" }}>{row.terms_version}</TableCell>
                <TableCell sx={{ color: "#111" }}>{formatAcceptedAt(row.accepted_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Box>
  );
}
