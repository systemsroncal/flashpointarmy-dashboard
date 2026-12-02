"use client";

import { CourseCompletionComparison } from "@/components/dashboard/courses/CourseCompletionComparison";
import type { CourseCompletionRow } from "@/lib/courses/course-completion-stats";
import DownloadOutlined from "@mui/icons-material/DownloadOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import SearchIcon from "@mui/icons-material/Search";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  FormControl,
  FormControlLabel,
  FormLabel,
  InputAdornment,
  Link as MuiLink,
  Radio,
  RadioGroup,
  TextField,
  Typography,
} from "@mui/material";
import Link from "next/link";
import {
  CourseProgressUsersTable,
  type CourseProgressRow,
  type CourseProgressSortKey,
} from "@/components/dashboard/courses/CourseProgressUsersTable";
import { StateChapterFilterControls } from "@/components/forms/StateChapterFilterControls";
import { matchesStateChapterFilter, type ChapterSearchRow } from "@/lib/chapters/chapter-search";
import { downloadExcelFromApi } from "@/lib/export/download-xlsx-client";
import { useEffect, useMemo, useState } from "react";

export type ProgressRoleFilter = "all" | "member" | "leader";

type Props = {
  courseTitle: string;
  courseSlug: string;
  courseId: string;
  rows: CourseProgressRow[];
  chapterOptions: ChapterSearchRow[];
  totalSessions: number;
  quizOnlySessionCount?: number;
  quizCount: number;
  appliesGrades: boolean;
  completionRow: CourseCompletionRow;
  totalRegisteredUsers: number;
  totalWithProgress: number;
  memberLeaderTotal?: number;
  /** Load the user table one page at a time instead of filtering the full list in the browser. */
  remote?: boolean;
  isSuperAdmin?: boolean;
  linkToPersonProfile?: boolean;
};

function filterByRole(rows: CourseProgressRow[], filter: ProgressRoleFilter): CourseProgressRow[] {
  if (filter === "all") return rows.filter((r) => r.roleBucket === "member" || r.roleBucket === "leader");
  if (filter === "member") return rows.filter((r) => r.roleBucket === "member");
  return rows.filter((r) => r.roleBucket === "leader");
}

export function CourseProgressPageClient({
  courseTitle,
  courseSlug,
  courseId,
  rows,
  chapterOptions,
  totalSessions,
  quizOnlySessionCount = 0,
  quizCount,
  appliesGrades,
  completionRow,
  totalRegisteredUsers,
  totalWithProgress,
  memberLeaderTotal: memberLeaderTotalProp,
  remote = false,
  isSuperAdmin = false,
  linkToPersonProfile = false,
}: Props) {
  const [roleFilter, setRoleFilter] = useState<ProgressRoleFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterState, setFilterState] = useState("all");
  const [filterChapterId, setFilterChapterId] = useState("all");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [remoteRows, setRemoteRows] = useState<CourseProgressRow[]>([]);
  const [remoteTotal, setRemoteTotal] = useState(0);
  const [tablePage, setTablePage] = useState(0);
  const [tableRowsPerPage, setTableRowsPerPage] = useState(25);
  const [sortKey, setSortKey] = useState<CourseProgressSortKey>("user");
  const [sortAsc, setSortAsc] = useState(true);
  const [searchCommitted, setSearchCommitted] = useState("");
  const [tableLoading, setTableLoading] = useState(remote);
  const [tableError, setTableError] = useState<string | null>(null);

  useEffect(() => {
    if (!remote) return;
    const tid = window.setTimeout(() => {
      setSearchCommitted(searchQuery.trim());
      setTablePage(0);
    }, 300);
    return () => window.clearTimeout(tid);
  }, [remote, searchQuery]);

  useEffect(() => {
    if (!remote) return;
    const controller = new AbortController();
    setTableLoading(true);
    setTableError(null);
    const params = new URLSearchParams({
      page: String(tablePage),
      perPage: String(tableRowsPerPage),
      role: roleFilter,
      chapterId: filterChapterId,
      state: filterState,
      sort: sortKey,
      order: sortAsc ? "asc" : "desc",
    });
    if (searchCommitted.length >= 2) params.set("q", searchCommitted);
    void fetch(`/api/courses/${courseId}/progress?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          rows?: CourseProgressRow[];
          total?: number;
          error?: string;
        };
        if (!res.ok) throw new Error(payload.error || "Could not load course progress.");
        setRemoteRows(payload.rows ?? []);
        setRemoteTotal(payload.total ?? 0);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setTableError(error instanceof Error ? error.message : "Could not load course progress.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setTableLoading(false);
      });
    return () => controller.abort();
  }, [
    remote,
    courseId,
    tablePage,
    tableRowsPerPage,
    roleFilter,
    filterChapterId,
    filterState,
    sortKey,
    sortAsc,
    searchCommitted,
  ]);

  const filteredRows = useMemo(() => {
    if (remote) return remoteRows;
    let list = filterByRole(rows, roleFilter);
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((r) => {
        const blob = [r.label, r.city ?? "", r.state ?? "", r.roleLabel].join(" ").toLowerCase();
        return blob.includes(q);
      });
    }
    list = list.filter((r) =>
      matchesStateChapterFilter(r.primaryChapterId, chapterOptions, filterState, filterChapterId)
    );
    return list;
  }, [remote, remoteRows, rows, roleFilter, searchQuery, filterState, filterChapterId, chapterOptions]);

  const memberLeaderTotal = useMemo(() => {
    if (typeof memberLeaderTotalProp === "number") return memberLeaderTotalProp;
    return rows.filter((r) => r.roleBucket === "member" || r.roleBucket === "leader").length;
  }, [memberLeaderTotalProp, rows]);

  async function handleExportExcel() {
    setExporting(true);
    setExportError(null);
    try {
      const params = new URLSearchParams({
        courseId,
        role: roleFilter,
        chapterId: filterChapterId,
        state: filterState,
      });
      await downloadExcelFromApi(
        `/api/export/course-progress?${params.toString()}`,
        `course-progress-${courseSlug}.xlsx`
      );
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <Box>
      <Typography variant="h6" sx={{ color: "primary.main", mb: 1 }}>
        Progress — {courseTitle}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Public URL: /dashboard/course/{courseSlug}
      </Typography>
      {quizOnlySessionCount > 0 ? (
        <Typography variant="body2" color="warning.main" sx={{ mb: 1.5, lineHeight: 1.55 }}>
          Progress uses <strong>{totalSessions}</strong> learner sessions only.{" "}
          <strong>{quizOnlySessionCount}</strong> quiz-only session
          {quizOnlySessionCount === 1 ? "" : "s"} in the editor are hidden from the course grid and not
          required for 100% completion.
        </Typography>
      ) : null}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2, lineHeight: 1.55 }}>
        <strong>{totalWithProgress}</strong> users have session activity in this course (
        {memberLeaderTotal} members or local leaders). That is expected: the list only includes people who
        opened or progressed at least one session — not all{" "}
        <strong>{totalRegisteredUsers.toLocaleString()}</strong> registered dashboard users. Admins and
        staff without a member/local leader role are excluded from the default view (same buckets as{" "}
        <MuiLink component={Link} href="/dashboard/reports" underline="hover" color="primary.light">
          Reports
        </MuiLink>
        ).
      </Typography>

      <Accordion
        defaultExpanded={false}
        disableGutters
        elevation={0}
        sx={{
          mb: 2.5,
          bgcolor: "rgba(0,0,0,0.45)",
          border: "1px solid rgba(255,215,0,0.14)",
          borderRadius: 1,
          "&::before": { display: "none" },
        }}
      >
        <AccordionSummary expandIcon={<ExpandMoreIcon sx={{ color: "primary.main" }} />}>
          <Box>
            <Typography variant="subtitle1" sx={{ color: "#90be6d", fontWeight: 700 }}>
              Course completion comparison
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Local leaders vs. members — started and completed every session (same chart as Reports)
            </Typography>
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 0 }}>
          <CourseCompletionComparison courses={[completionRow]} fixedCourseId={courseId} />
        </AccordionDetails>
      </Accordion>

      {exportError ? (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setExportError(null)}>
          {exportError}
        </Alert>
      ) : null}

      <FormControl component="fieldset" sx={{ mb: 2 }}>
        <FormLabel component="legend" sx={{ color: "text.secondary", fontSize: "0.875rem", mb: 0.5 }}>
          Show users
        </FormLabel>
        <RadioGroup
          row
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value as ProgressRoleFilter);
            setTablePage(0);
          }}
        >
          <FormControlLabel value="all" control={<Radio size="small" />} label="Members + local leaders" />
          <FormControlLabel value="member" control={<Radio size="small" />} label="Members only" />
          <FormControlLabel value="leader" control={<Radio size="small" />} label="Local leaders only" />
        </RadioGroup>
      </FormControl>

      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          flexWrap: { md: "wrap" },
          gap: 1.5,
          mb: 2,
          alignItems: { md: "flex-start" },
          width: "100%",
          minWidth: 0,
        }}
      >
        <TextField
          size="small"
          label="Search"
          placeholder="Name, city, state, role…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          sx={{
            width: { xs: "100%", md: "auto" },
            flex: { md: "1 1 280px" },
            minWidth: { md: 260 },
            maxWidth: { md: 480 },
          }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
        />
        {chapterOptions.length > 0 ? (
          <StateChapterFilterControls
            chapters={chapterOptions}
            filterState={filterState}
            filterChapterId={filterChapterId}
            onStateChange={(value) => {
              setFilterState(value);
              setTablePage(0);
            }}
            onChapterChange={(value) => {
              setFilterChapterId(value);
              setTablePage(0);
            }}
          />
        ) : null}
        {isSuperAdmin ? (
        <Button
          variant="outlined"
          size="small"
          startIcon={<DownloadOutlined />}
          disabled={exporting}
          onClick={() => void handleExportExcel()}
          sx={{ alignSelf: { xs: "stretch", md: "flex-start" }, whiteSpace: "nowrap" }}
        >
          {exporting ? "Exporting…" : "Export to Excel"}
        </Button>
        ) : null}
      </Box>

      {tableError ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {tableError}
        </Alert>
      ) : null}

      <CourseProgressUsersTable
        rows={filteredRows}
        totalSessions={totalSessions}
        quizCount={quizCount}
        linkToPersonProfile={linkToPersonProfile}
        server={
          remote
            ? {
                count: remoteTotal,
                page: tablePage,
                rowsPerPage: tableRowsPerPage,
                sortKey,
                sortAsc,
                loading: tableLoading,
                onPageChange: setTablePage,
                onRowsPerPageChange: (value) => {
                  setTableRowsPerPage(value);
                  setTablePage(0);
                },
                onSort: (key, asc) => {
                  setSortKey(key);
                  setSortAsc(asc);
                  setTablePage(0);
                },
              }
            : undefined
        }
      />

      {!appliesGrades ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
          This course has grades disabled; quiz scores are still listed per attempt when quizzes exist.
        </Typography>
      ) : null}
    </Box>
  );
}
