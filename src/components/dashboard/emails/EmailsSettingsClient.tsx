"use client";

import { renderTemplatedEmail, type EmailBranding } from "@/lib/mail/render-email";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { LaunchDefaultPasswordPanel } from "@/components/dashboard/emails/LaunchDefaultPasswordPanel";
import { EmailDeliverySettingsPanel } from "@/components/dashboard/emails/EmailDeliverySettingsPanel";
import { Fragment, useEffect, useMemo, useState } from "react";

type Branding = EmailBranding;

const BRANDING_DEFAULTS: Branding = {
  logo_url: null,
  logo_bg_color: "#111111",
  container_bg_color: "#0b0b0d",
  body_bg_color: "#101215",
  body_text_color: "#e5e7eb",
  body_link_color: "#c9a227",
  footer_text_color: "#a1a1aa",
  footer_html: "<p>© {current_year}</p>",
};

function normalizeBranding(input: Branding): Branding {
  return {
    logo_url: input.logo_url ?? null,
    logo_bg_color: input.logo_bg_color?.trim() || BRANDING_DEFAULTS.logo_bg_color,
    container_bg_color: input.container_bg_color?.trim() || BRANDING_DEFAULTS.container_bg_color,
    body_bg_color: input.body_bg_color?.trim() || BRANDING_DEFAULTS.body_bg_color,
    body_text_color: input.body_text_color?.trim() || BRANDING_DEFAULTS.body_text_color,
    body_link_color: input.body_link_color?.trim() || BRANDING_DEFAULTS.body_link_color,
    footer_text_color: input.footer_text_color?.trim() || BRANDING_DEFAULTS.footer_text_color,
    footer_html: input.footer_html?.trim() || BRANDING_DEFAULTS.footer_html,
  };
}

function ColorField({
  label,
  value,
  onChange,
  disabled,
  helperText,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  helperText?: string;
}) {
  const pickerValue = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#101215";
  return (
    <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ flex: 1, minWidth: 0 }}>
      <TextField
        type="color"
        value={pickerValue}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        label=" "
        InputLabelProps={{ shrink: true }}
        sx={{
          width: 72,
          flexShrink: 0,
          "& input": { height: 40, cursor: disabled ? "default" : "pointer" },
        }}
      />
      <TextField
        label={label}
        fullWidth
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        helperText={helperText}
      />
    </Stack>
  );
}

type TemplateRow = {
  id: string;
  template_key: string;
  subject: string;
  body_html: string;
};

const PREVIEW_SHORTCODES: Record<string, string> = {
  user_fullname: "Jane Doe",
  user_email: "jane@example.com",
  validateemail_url: "https://example.com/auth/verify?token=demo",
  resetpassword_url: "https://example.com/auth/reset-password?token=demo",
  gathering_title: "Sunday gathering",
  gathering_url: "https://example.com/dashboard/gatherings/demo",
  app_name:
    "FlashPoint Army Chapters Command Center - Connect. Grow. Lead. Mobile. Impact Your City.",
  current_year: String(new Date().getFullYear()),
  otp: "123456",
  course_title: "Biblical Citizenship",
  admin_note: "Please continue with your next step.",
  admin_note_html:
    "<p><strong>Note from our team:</strong> Please continue with your next step.</p>",
  mission_briefing_url: "https://example.com/dashboard/training/mission-briefing",
  training_url: "https://example.com/dashboard/training",
  mission_update_title: "New resources for your chapter",
  mission_update_url: "https://example.com/dashboard/notifications?update=demo",
  mission_update_preview_html:
    "<p>We published new guidance for local leaders. Sign in to read the full update and any attached resources.</p>",
  profile_url: "https://example.com/dashboard/mobilize/profile/demo",
  group_name: "Alabama Chapter",
  group_url: "https://example.com/dashboard/mobilize/groups/demo",
};

const TEMPLATE_LABELS: Record<string, string> = {
  verify_email: "Verify email",
  password_reset: "Password reset",
  local_leader_assigned: "Local leader application",
  gathering_created: "New gathering",
  register_otp: "Registration OTP (sign-up)",
  certificate_request_approved: "Certificate request approved",
  certificate_request_rejected: "Certificate request rejected",
  mission_update_new: "New Mission Update",
  account_verified: "Account verified",
  group_leader_assigned: "Group leader assigned",
};

type EmailLogSortKey =
  | "created_at"
  | "status"
  | "template"
  | "from_address"
  | "to_address"
  | "subject"
  | "error_message";

export type EmailSendLogRow = {
  id: string;
  created_at: string;
  status: string;
  template_key: string | null;
  from_address: string | null;
  to_address: string;
  subject: string | null;
  body_preview: string | null;
  error_message: string | null;
  triggered_by_user_id: string | null;
};

const TEMPLATE_SHORTCODE_HINTS: Record<string, string> = {
  verify_email:
    "{user_fullname}, {user_email}, {validateemail_url}, {current_year}, {app_name}",
  password_reset:
    "{user_fullname}, {user_email}, {resetpassword_url}, {current_year}, {app_name}",
  local_leader_assigned:
    "{user_fullname}, {user_email}, {current_year}, {app_name}",
  gathering_created:
    "{user_fullname}, {user_email}, {gathering_title}, {gathering_url}, {current_year}, {app_name}",
  register_otp:
    "{otp}, {user_email}, {user_fullname}, {app_name}, {current_year} (link shortcodes unused)",
  certificate_request_approved:
    "{user_fullname}, {user_email}, {course_title}, {admin_note}, {admin_note_html}, {mission_briefing_url}, {training_url}, {current_year}, {app_name}",
  certificate_request_rejected:
    "{user_fullname}, {user_email}, {course_title}, {admin_note}, {admin_note_html}, {current_year}, {app_name}",
  mission_update_new:
    "{user_fullname}, {user_email}, {mission_update_title}, {mission_update_url}, {mission_update_preview_html}, {current_year}, {app_name}",
  account_verified:
    "{user_fullname}, {user_email}, {profile_url}, {current_year}, {app_name}",
  group_leader_assigned:
    "{user_fullname}, {user_email}, {group_name}, {group_url}, {current_year}, {app_name}",
};

function initialTabIndex(isSuperAdmin: boolean, initialTab?: string): number {
  if (!isSuperAdmin) return 0;
  if (initialTab === "sending") return 2;
  return 0;
}

export function EmailsSettingsClient({
  isSuperAdmin,
  initialBranding,
  initialTemplates,
  initialLogs,
  defaultTestEmail,
  canEdit,
  initialTab,
  gmailConnected,
  gmailError,
}: {
  isSuperAdmin: boolean;
  initialBranding: Branding;
  initialTemplates: TemplateRow[];
  initialLogs: EmailSendLogRow[];
  defaultTestEmail: string;
  canEdit: boolean;
  initialTab?: string;
  gmailConnected?: boolean;
  gmailError?: string;
}) {
  const [branding, setBranding] = useState<Branding>(() => normalizeBranding(initialBranding));
  const [templates, setTemplates] = useState<TemplateRow[]>(initialTemplates);
  const [selectedKey, setSelectedKey] = useState(
    initialTemplates[0]?.template_key ?? "verify_email"
  );

  const currentTpl = templates.find((t) => t.template_key === selectedKey);
  const [subject, setSubject] = useState(currentTpl?.subject ?? "");
  const [bodyHtml, setBodyHtml] = useState(currentTpl?.body_html ?? "");

  const [savingBrand, setSavingBrand] = useState(false);
  const [savingTpl, setSavingTpl] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState(() => initialTabIndex(isSuperAdmin, initialTab));
  const [logs, setLogs] = useState<EmailSendLogRow[]>(initialLogs);
  const [testEmail, setTestEmail] = useState(defaultTestEmail);
  const [testSending, setTestSending] = useState(false);
  const [logsLoading, setLogsLoading] = useState(false);
  const [detailLog, setDetailLog] = useState<EmailSendLogRow | null>(null);
  const [previewLog, setPreviewLog] = useState<EmailSendLogRow | null>(null);
  const [logSearch, setLogSearch] = useState("");
  const [logOrderBy, setLogOrderBy] = useState<EmailLogSortKey>("created_at");
  const [logOrder, setLogOrder] = useState<"asc" | "desc">("desc");
  const [logPage, setLogPage] = useState(0);
  const [logsRowsPerPage, setLogsRowsPerPage] = useState(25);
  /** Defer heavy MUI tree until after mount so password-manager extensions (e.g. Proton Pass) cannot break SSR hydration. */
  const [hydrationSafe, setHydrationSafe] = useState(false);
  useEffect(() => {
    setHydrationSafe(true);
  }, []);


  useEffect(() => {
    setLogs(initialLogs);
  }, [initialLogs]);

  function handleLogSort(property: EmailLogSortKey) {
    const isAsc = logOrderBy === property && logOrder === "asc";
    setLogOrder(isAsc ? "desc" : "asc");
    setLogOrderBy(property);
  }

  const displayedLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    const base = !q
      ? logs
      : logs.filter((row) => {
          const tpl = row.template_key
            ? (TEMPLATE_LABELS[row.template_key] ?? row.template_key)
            : "";
          const blob = [
            new Date(row.created_at).toLocaleString(),
            row.status,
            tpl,
            row.from_address ?? "",
            row.to_address,
            row.subject ?? "",
            row.error_message ?? "",
          ]
            .join(" ")
            .toLowerCase();
          return blob.includes(q);
        });
    const dir = logOrder === "asc" ? 1 : -1;
    return [...base].sort((a, b) => {
      const cmpStr = (x: string | null | undefined, y: string | null | undefined) =>
        dir * String(x ?? "").localeCompare(String(y ?? ""), undefined, { sensitivity: "base" });
      switch (logOrderBy) {
        case "created_at": {
          const ta = new Date(a.created_at).getTime();
          const tb = new Date(b.created_at).getTime();
          return dir * (ta - tb);
        }
        case "status":
          return cmpStr(a.status, b.status);
        case "template": {
          const la = a.template_key
            ? (TEMPLATE_LABELS[a.template_key] ?? a.template_key)
            : "";
          const lb = b.template_key
            ? (TEMPLATE_LABELS[b.template_key] ?? b.template_key)
            : "";
          return cmpStr(la, lb);
        }
        case "from_address":
          return cmpStr(a.from_address, b.from_address);
        case "to_address":
          return cmpStr(a.to_address, b.to_address);
        case "subject":
          return cmpStr(a.subject, b.subject);
        case "error_message":
          return cmpStr(a.error_message, b.error_message);
        default:
          return 0;
      }
    });
  }, [logs, logSearch, logOrder, logOrderBy]);

  useEffect(() => {
    setLogPage(0);
  }, [logSearch, logOrderBy, logOrder]);

  const pagedLogs = useMemo(() => {
    if (logsRowsPerPage < 0) return displayedLogs;
    return displayedLogs.slice(
      logPage * logsRowsPerPage,
      logPage * logsRowsPerPage + logsRowsPerPage
    );
  }, [displayedLogs, logPage, logsRowsPerPage]);

  async function refreshLogs() {
    setLogsLoading(true);
    try {
      const res = await fetch("/api/email/settings/logs");
      const data = (await res.json()) as { logs?: EmailSendLogRow[]; error?: string };
      if (res.ok && data.logs) setLogs(data.logs);
    } finally {
      setLogsLoading(false);
    }
  }

  async function sendTestEmail() {
    const to = testEmail.trim();
    if (!to || !to.includes("@")) {
      setErr("Enter a valid email for the test send.");
      return;
    }
    setTestSending(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/email/settings/test-send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_key: selectedKey, to_email: to }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Test send failed");
      setMsg(`Test email sent to ${to} using template “${TEMPLATE_LABELS[selectedKey] ?? selectedKey}”.`);
      void refreshLogs();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Test send failed");
    } finally {
      setTestSending(false);
    }
  }

  const handleSelectTemplate = (key: string) => {
    const t = templates.find((x) => x.template_key === key);
    setSelectedKey(key);
    setSubject(t?.subject ?? "");
    setBodyHtml(t?.body_html ?? "");
  };

  const brandingPreview = useMemo(() => {
    return renderTemplatedEmail(
      branding,
      {
        subject: "Preview subject",
        body_html:
          '<p>This is sample <strong>body</strong> content for branding preview.</p><p><a href="https://example.com">Sample link</a></p>',
      },
      PREVIEW_SHORTCODES
    );
  }, [branding]);

  const templatePreview = useMemo(() => {
    return renderTemplatedEmail(
      branding,
      { subject, body_html: bodyHtml },
      PREVIEW_SHORTCODES
    );
  }, [branding, subject, bodyHtml]);

  if (initialTemplates.length === 0) {
    return (
      <Alert severity="warning">
        No email templates were found. Apply migration 012 (email module) in Supabase and refresh this page.
      </Alert>
    );
  }

  async function saveBranding() {
    setErr(null);
    setMsg(null);
    setSavingBrand(true);
    try {
      const res = await fetch("/api/email/settings/branding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logo_url: branding.logo_url?.trim() || null,
          logo_bg_color: branding.logo_bg_color,
          container_bg_color: branding.container_bg_color,
          body_bg_color: branding.body_bg_color,
          body_text_color: branding.body_text_color,
          body_link_color: branding.body_link_color,
          footer_text_color: branding.footer_text_color,
          footer_html: branding.footer_html,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Save failed");
      setMsg("Branding saved.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSavingBrand(false);
    }
  }

  async function saveTemplate() {
    setErr(null);
    setMsg(null);
    setSavingTpl(true);
    try {
      const res = await fetch("/api/email/settings/template", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_key: selectedKey,
          subject,
          body_html: bodyHtml,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Save failed");
      setTemplates((prev) =>
        prev.map((t) =>
          t.template_key === selectedKey ? { ...t, subject, body_html: bodyHtml } : t
        )
      );
      setMsg("Template saved.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSavingTpl(false);
    }
  }

  if (!hydrationSafe) {
    return (
      <Box
        sx={{
          minHeight: 320,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        aria-busy="true"
        aria-label="Loading email settings"
      >
        <CircularProgress size={28} />
      </Box>
    );
  }

  return (
    <Stack spacing={3}>
      <Typography variant="h5">Email configuration</Typography>
      <Typography variant="body2" color="text.secondary">
        Global layout (logo area, colors, footer) wraps every transactional email. Each template only stores the inner
        HTML body and subject line. Body background, text, and link colors apply to every template automatically.
      </Typography>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Tab label="Templates &amp; branding" />
        <Tab label="Email send log" />
        {isSuperAdmin ? <Tab label="Sending (Gmail / SMTP)" /> : null}
        {isSuperAdmin ? <Tab label="Launch passwords" /> : null}
      </Tabs>

      {msg && <Alert severity="success">{msg}</Alert>}
      {err && <Alert severity="error">{err}</Alert>}

      {tab === 1 ? (
        <Paper sx={{ p: 2, overflow: "auto" }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Typography variant="subtitle1">Recent sends</Typography>
            <Button size="small" variant="outlined" onClick={() => void refreshLogs()} disabled={logsLoading}>
              {logsLoading ? "Loading…" : "Refresh"}
            </Button>
          </Stack>
          <Alert severity="info" sx={{ mb: 2 }}>
            Status <strong>sent</strong> means the mail server accepted the message (SMTP handoff). It does not
            guarantee inbox delivery — check spam, Promotions, or a different address if the recipient still does not
            see it. Compare the <strong>To</strong> column with the member&apos;s login email in People.
          </Alert>
          {logs.length === 0 ? (
            <Typography color="text.secondary">
              No log entries yet. Apply migration 015 if this table is missing.
            </Typography>
          ) : (
            <>
              <TextField
                size="small"
                fullWidth
                label="Search log"
                placeholder="Time, status, template, addresses, subject…"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                sx={{ mb: 2, maxWidth: 480 }}
              />
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>
                    <TableSortLabel
                      active={logOrderBy === "created_at"}
                      direction={logOrderBy === "created_at" ? logOrder : "asc"}
                      onClick={() => handleLogSort("created_at")}
                    >
                      Time
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={logOrderBy === "status"}
                      direction={logOrderBy === "status" ? logOrder : "asc"}
                      onClick={() => handleLogSort("status")}
                    >
                      Status
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={logOrderBy === "template"}
                      direction={logOrderBy === "template" ? logOrder : "asc"}
                      onClick={() => handleLogSort("template")}
                    >
                      Template
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={logOrderBy === "from_address"}
                      direction={logOrderBy === "from_address" ? logOrder : "asc"}
                      onClick={() => handleLogSort("from_address")}
                    >
                      From
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={logOrderBy === "to_address"}
                      direction={logOrderBy === "to_address" ? logOrder : "asc"}
                      onClick={() => handleLogSort("to_address")}
                    >
                      To
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={logOrderBy === "subject"}
                      direction={logOrderBy === "subject" ? logOrder : "asc"}
                      onClick={() => handleLogSort("subject")}
                    >
                      Subject
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ minWidth: 160 }}>
                    <TableSortLabel
                      active={logOrderBy === "error_message"}
                      direction={logOrderBy === "error_message" ? logOrder : "asc"}
                      onClick={() => handleLogSort("error_message")}
                    >
                      Error / details
                    </TableSortLabel>
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    Actions
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pagedLogs.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell sx={{ whiteSpace: "nowrap", fontSize: "0.75rem" }}>
                      {new Date(row.created_at).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={row.status}
                        color={row.status === "sent" ? "success" : "error"}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>
                      {row.template_key
                        ? (TEMPLATE_LABELS[row.template_key] ?? row.template_key)
                        : "—"}
                    </TableCell>
                    <TableCell sx={{ maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis" }}>
                      {row.from_address ?? "—"}
                    </TableCell>
                    <TableCell sx={{ maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis" }}>
                      {row.to_address}
                    </TableCell>
                    <TableCell sx={{ maxWidth: 200, fontSize: "0.8rem" }}>{row.subject ?? "—"}</TableCell>
                    <TableCell sx={{ maxWidth: 220, fontSize: "0.72rem", verticalAlign: "top" }}>
                      {row.error_message ? (
                        <Typography color="error" component="span" sx={{ wordBreak: "break-word" }}>
                          {row.error_message}
                        </Typography>
                      ) : (
                        <Typography color="text.secondary" variant="body2">
                          —
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      <Tooltip title="All details">
                        <IconButton
                          size="small"
                          aria-label="View full log details"
                          onClick={() => setDetailLog(row)}
                        >
                          <InfoOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Email preview (rendered)">
                        <span>
                          <IconButton
                            size="small"
                            aria-label="Preview email as sent"
                            onClick={() => setPreviewLog(row)}
                            disabled={!row.body_preview?.trim()}
                          >
                            <VisibilityOutlinedIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {displayedLogs.length === 0 && logs.length > 0 ? (
                  <TableRow>
                    <TableCell colSpan={8}>
                      <Typography variant="body2" color="text.secondary">
                        No log entries match this search.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
            {displayedLogs.length > 0 ? (
              <TablePagination
                component="div"
                count={displayedLogs.length}
                page={logsRowsPerPage < 0 ? 0 : logPage}
                onPageChange={(_, next) => setLogPage(next)}
                rowsPerPage={logsRowsPerPage}
                onRowsPerPageChange={(e) => {
                  const v = Number(e.target.value);
                  setLogsRowsPerPage(v);
                  setLogPage(0);
                }}
                rowsPerPageOptions={[10, 20, 25, 50, 100, { label: "All", value: -1 }]}
                labelRowsPerPage="Rows per page"
                labelDisplayedRows={({ from, to, count }) =>
                  `${from}–${to} of ${count !== -1 ? count : to}`
                }
              />
            ) : null}
            </>
          )}
        </Paper>
      ) : null}

      {isSuperAdmin && tab === 2 ? (
        <Paper sx={{ p: 2 }}>
          <Typography variant="subtitle1" gutterBottom>
            Sending — Google Workspace (OAuth) or server SMTP
          </Typography>
          <EmailDeliverySettingsPanel gmailConnected={gmailConnected} gmailError={gmailError} />
        </Paper>
      ) : null}

      {isSuperAdmin && tab === 3 ? (
        <Paper sx={{ p: 2 }}>
          <Typography variant="subtitle1" gutterBottom>
            Launch — default password
          </Typography>
          <LaunchDefaultPasswordPanel />
        </Paper>
      ) : null}

      {tab === 0 ? (
      <Fragment>
      <Paper sx={{ p: 2 }}>
        <Typography variant="subtitle1" gutterBottom>
          Branding &amp; layout
        </Typography>
        <Stack
          direction={{ xs: "column", lg: "row" }}
          spacing={2}
          alignItems="flex-start"
        >
          <Stack spacing={2} sx={{ flex: 1, minWidth: 0 }} useFlexGap>
            <TextField
              label="Logo image URL"
              fullWidth
              value={branding.logo_url ?? ""}
              onChange={(e) =>
                setBranding((b) => ({ ...b, logo_url: e.target.value || null }))
              }
              disabled={!canEdit}
              helperText="Public HTTPS URL. If empty, a text title is shown."
            />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <ColorField
                label="Logo strip background"
                value={branding.logo_bg_color}
                onChange={(value) => setBranding((b) => ({ ...b, logo_bg_color: value }))}
                disabled={!canEdit}
              />
              <ColorField
                label="Outer container background"
                value={branding.container_bg_color}
                onChange={(value) => setBranding((b) => ({ ...b, container_bg_color: value }))}
                disabled={!canEdit}
                helperText="Background behind the email card"
              />
            </Stack>
            <Typography variant="subtitle2" sx={{ mt: 0.5 }}>
              Body colors
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.5 }}>
              Applied to every template body (background, text, and links).
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <ColorField
                label="Body background"
                value={branding.body_bg_color ?? BRANDING_DEFAULTS.body_bg_color!}
                onChange={(value) => setBranding((b) => ({ ...b, body_bg_color: value }))}
                disabled={!canEdit}
                helperText="e.g. #ffffff"
              />
              <ColorField
                label="Body text color"
                value={branding.body_text_color ?? BRANDING_DEFAULTS.body_text_color!}
                onChange={(value) => setBranding((b) => ({ ...b, body_text_color: value }))}
                disabled={!canEdit}
                helperText="e.g. #111111"
              />
              <ColorField
                label="Body link color"
                value={branding.body_link_color ?? BRANDING_DEFAULTS.body_link_color!}
                onChange={(value) => setBranding((b) => ({ ...b, body_link_color: value }))}
                disabled={!canEdit}
                helperText="e.g. #1d4ed8"
              />
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "center" }}>
              <ColorField
                label="Footer text color"
                value={branding.footer_text_color ?? BRANDING_DEFAULTS.footer_text_color!}
                onChange={(value) => setBranding((b) => ({ ...b, footer_text_color: value }))}
                disabled={!canEdit}
              />
              {canEdit ? (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() =>
                    setBranding((b) => ({
                      ...b,
                      body_bg_color: "#ffffff",
                      body_text_color: "#111111",
                      body_link_color: "#1d4ed8",
                      footer_text_color: "#666666",
                      container_bg_color: "#f4f4f5",
                    }))
                  }
                  sx={{ alignSelf: { xs: "flex-start", sm: "center" }, whiteSpace: "nowrap", mt: { sm: 1 } }}
                >
                  Apply white body theme
                </Button>
              ) : null}
            </Stack>
            <TextField
              label="Footer HTML"
              fullWidth
              multiline
              minRows={4}
              value={branding.footer_html}
              onChange={(e) =>
                setBranding((b) => ({ ...b, footer_html: e.target.value }))
              }
              disabled={!canEdit}
              helperText={`Shortcodes: {current_year}, {app_name}. Example: <p>© {current_year}</p>`}
            />
            <Button
              variant="contained"
              onClick={saveBranding}
              disabled={!canEdit || savingBrand}
            >
              {savingBrand ? "Saving…" : "Save branding"}
            </Button>
          </Stack>
          <Box sx={{ flex: 1, minWidth: 0, width: "100%" }}>
            <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
              Live preview (sample body)
            </Typography>
            <Box
              sx={{
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 1,
                overflow: "auto",
                maxHeight: 420,
                bgcolor: "grey.900",
              }}
            >
              <Box
                component="div"
                dangerouslySetInnerHTML={{ __html: brandingPreview.html }}
              />
            </Box>
          </Box>
        </Stack>
      </Paper>

      <Divider />

      <Paper sx={{ p: 2 }}>
        <Typography variant="subtitle1" gutterBottom>
          Message templates
        </Typography>
        <FormControl fullWidth sx={{ maxWidth: 400, mb: 2 }}>
          <InputLabel id="tpl-select">Template</InputLabel>
          <Select
            labelId="tpl-select"
            label="Template"
            value={selectedKey}
            onChange={(e) => handleSelectTemplate(e.target.value)}
          >
            {templates.map((t) => (
              <MenuItem key={t.template_key} value={t.template_key}>
                {TEMPLATE_LABELS[t.template_key] ?? t.template_key}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
          Shortcodes for this template: {TEMPLATE_SHORTCODE_HINTS[selectedKey] ?? "—"}
        </Typography>

        <Stack
          direction={{ xs: "column", lg: "row" }}
          spacing={2}
          alignItems="flex-start"
        >
          <Stack spacing={2} sx={{ flex: 1, minWidth: 0 }} useFlexGap>
            <TextField
              label="Subject"
              fullWidth
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              disabled={!canEdit}
            />
            <TextField
              label="Body HTML"
              fullWidth
              multiline
              minRows={12}
              value={bodyHtml}
              onChange={(e) => setBodyHtml(e.target.value)}
              disabled={!canEdit}
              InputProps={{ sx: { fontFamily: "monospace", fontSize: 13 } }}
            />
            <Button
              variant="contained"
              onClick={saveTemplate}
              disabled={!canEdit || savingTpl}
            >
              {savingTpl ? "Saving…" : "Save template"}
            </Button>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" gutterBottom>
              Test send (current template)
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
              Uses sample shortcodes (Jane D., demo links). Sends appear in the Email send log tab.
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
              <TextField
                label="Send test to"
                type="email"
                size="small"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                disabled={!canEdit}
                sx={{ flex: 1, minWidth: 200 }}
              />
              <Button
                variant="outlined"
                onClick={() => void sendTestEmail()}
                disabled={!canEdit || testSending}
              >
                {testSending ? "Sending…" : "Send test email"}
              </Button>
            </Stack>
          </Stack>
          <Box sx={{ flex: 1, minWidth: 0, width: "100%" }}>
            <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
              Live preview (subject: {templatePreview.subject})
            </Typography>
            <Box
              sx={{
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 1,
                overflow: "auto",
                maxHeight: 520,
                bgcolor: "grey.900",
              }}
            >
              <Box
                component="div"
                dangerouslySetInnerHTML={{ __html: templatePreview.html }}
              />
            </Box>
          </Box>
        </Stack>
      </Paper>
      </Fragment>
      ) : null}

      <Dialog
        open={detailLog != null}
        onClose={() => setDetailLog(null)}
        maxWidth="md"
        fullWidth
        scroll="paper"
      >
        <DialogTitle>Email send log — full details</DialogTitle>
        <DialogContent dividers>
          {detailLog ? (
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Log ID
                </Typography>
                <Typography variant="body2" sx={{ fontFamily: "monospace", fontSize: "0.8rem", wordBreak: "break-all" }}>
                  {detailLog.id}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Created at
                </Typography>
                <Typography variant="body2">{new Date(detailLog.created_at).toLocaleString()}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Status
                </Typography>
                <Typography variant="body2">{detailLog.status}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Template key
                </Typography>
                <Typography variant="body2">
                  {detailLog.template_key
                    ? (TEMPLATE_LABELS[detailLog.template_key] ?? detailLog.template_key)
                    : "—"}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  From
                </Typography>
                <Typography variant="body2" sx={{ wordBreak: "break-all" }}>
                  {detailLog.from_address ?? "—"}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  To
                </Typography>
                <Typography variant="body2" sx={{ wordBreak: "break-all" }}>
                  {detailLog.to_address}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Subject
                </Typography>
                <Typography variant="body2" sx={{ wordBreak: "break-word" }}>
                  {detailLog.subject ?? "—"}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Details
                </Typography>
                <Typography
                  variant="body2"
                  color={
                    detailLog.error_message && detailLog.status === "failed"
                      ? "error"
                      : "text.secondary"
                  }
                  sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
                >
                  {detailLog.error_message ?? "— (no error — send succeeded or error not recorded)"}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Triggered by user ID
                </Typography>
                <Typography variant="body2" sx={{ fontFamily: "monospace", fontSize: "0.8rem", wordBreak: "break-all" }}>
                  {detailLog.triggered_by_user_id ?? "—"}
                </Typography>
              </Box>
              <Divider />
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  Body HTML (full, as logged)
                </Typography>
                <TextField
                  value={detailLog.body_preview ?? ""}
                  fullWidth
                  multiline
                  minRows={8}
                  maxRows={20}
                  InputProps={{ readOnly: true, sx: { fontFamily: "monospace", fontSize: 12 } }}
                  placeholder="No body was stored for this row."
                />
              </Box>
            </Stack>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailLog(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={previewLog != null}
        onClose={() => setPreviewLog(null)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>Email preview</DialogTitle>
        <DialogContent>
          {previewLog ? (
            <Stack spacing={1.5}>
              <Typography variant="body2" color="text.secondary">
                <strong>Subject:</strong> {previewLog.subject ?? "—"}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                <strong>To:</strong> {previewLog.to_address}
              </Typography>
              <Typography variant="caption" color="text.secondary" display="block">
                Rendered HTML in an isolated frame (no scripts). This approximates how the message looks in a mail
                client.
              </Typography>
              {previewLog.body_preview?.trim() ? (
                <Box
                  sx={{
                    borderRadius: 1,
                    overflow: "hidden",
                    border: "1px solid",
                    borderColor: "divider",
                    bgcolor: "grey.100",
                  }}
                >
                  <iframe
                    title="Email HTML preview"
                    srcDoc={previewLog.body_preview}
                    sandbox=""
                    style={{
                      width: "100%",
                      height: 560,
                      border: "none",
                      display: "block",
                      background: "#ffffff",
                    }}
                  />
                </Box>
              ) : (
                <Typography color="text.secondary">No HTML body was logged for this entry.</Typography>
              )}
            </Stack>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPreviewLog(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
