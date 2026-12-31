import { loadLeaderboard, loadUserStanding } from "@/lib/news/share-points";
import { requireServerUser } from "@/lib/auth/server-session";
import { Button, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function NewsLeaderboardPage() {
  const { user } = await requireServerUser();
  const [rows, standing] = await Promise.all([loadLeaderboard(50), loadUserStanding(user.id)]);

  return (
    <Stack spacing={2}>
      <Paper sx={{ p: 2.5, bgcolor: "rgba(0,0,0,0.45)" }}>
        <Typography variant="h5" sx={{ fontWeight: 800 }}>
          News leaderboard
        </Typography>
        <Typography sx={{ mt: 1 }}>
          Your points: {standing.points}. Rank: {standing.rank ?? "—"}.{" "}
          {standing.remainingToGoal === 0 ? "You reached 10,000 points." : `${standing.remainingToGoal} points to 10,000.`}
        </Typography>
        <Button component={Link} href="/dashboard/news" size="small" sx={{ mt: 1 }}>
          Back to News
        </Button>
      </Paper>
      <Paper sx={{ p: 1, bgcolor: "rgba(0,0,0,0.45)" }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Rank</TableCell>
              <TableCell>Member</TableCell>
              <TableCell align="right">Points</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3}>No shares have earned points yet.</TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.userId} selected={row.userId === user.id}>
                  <TableCell>{row.rank}</TableCell>
                  <TableCell>{row.name}</TableCell>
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
