import { loadAdminNewsReport } from "@/lib/news/share-points";
import { isChapterStaffRole, loadUserRoleNames } from "@/lib/auth/user-roles";
import { requireServerUser } from "@/lib/auth/server-session";
import { Button, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function NewsAdminPage() {
  const { supabase, user } = await requireServerUser();
  const roles = await loadUserRoleNames(supabase, user.id);
  if (!isChapterStaffRole(roles)) {
    return (
      <Paper sx={{ p: 2.5, bgcolor: "rgba(0,0,0,0.45)" }}>
        <Typography color="error">You do not have access to News admin.</Typography>
      </Paper>
    );
  }

  const report = await loadAdminNewsReport();

  return (
    <Stack spacing={2}>
      <Paper sx={{ p: 2.5, bgcolor: "rgba(0,0,0,0.45)" }}>
        <Typography variant="h5" sx={{ fontWeight: 800 }}>
          News admin
        </Typography>
        <Button component={Link} href="/dashboard/news" size="small" sx={{ mt: 1 }}>
          Back to News
        </Button>
      </Paper>

      <Paper sx={{ p: 2.5, bgcolor: "rgba(0,0,0,0.45)" }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
          Winner
        </Typography>
        {report.winner ? (
          <Typography>
            {report.winner.name} reached {report.winner.points} points at {report.winner.reachedAt}.
          </Typography>
        ) : (
          <Typography>No winner yet. The first person to reach 10,000 points is recorded once.</Typography>
        )}
      </Paper>

      <Paper sx={{ p: 1, bgcolor: "rgba(0,0,0,0.45)" }}>
        <Typography variant="h6" sx={{ fontWeight: 700, p: 1.5 }}>
          Leaderboard
        </Typography>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Rank</TableCell>
              <TableCell>Member</TableCell>
              <TableCell align="right">Points</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {report.leaderboard.map((row) => (
              <TableRow key={row.userId}>
                <TableCell>{row.rank}</TableCell>
                <TableCell>{row.name}</TableCell>
                <TableCell align="right">{row.points}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      <Paper sx={{ p: 1, bgcolor: "rgba(0,0,0,0.45)" }}>
        <Typography variant="h6" sx={{ fontWeight: 700, p: 1.5 }}>
          Point history
        </Typography>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>When</TableCell>
              <TableCell>Member</TableCell>
              <TableCell>Story</TableCell>
              <TableCell>Network</TableCell>
              <TableCell align="right">Points</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {report.history.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5}>No point history yet.</TableCell>
              </TableRow>
            ) : (
              report.history.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.createdAt}</TableCell>
                  <TableCell>{row.name}</TableCell>
                  <TableCell>{row.newsSlug}</TableCell>
                  <TableCell>{row.network}</TableCell>
                  <TableCell align="right">{row.points}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Paper>
    </Stack>
  );
}
