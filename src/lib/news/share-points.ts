import { createAdminClient } from "@/utils/supabase/admin";
import {
  NEWS_SHARE_GOAL,
  NEWS_SHARE_POINTS,
  dailyPointLimit,
  isNewsShareNetwork,
  type NewsShareNetwork,
} from "@/lib/news/fptn-news";

export type ShareAwardResult = {
  awarded: boolean;
  reason: string;
  points: number;
  total: number;
  daily: number;
  dailyLimit: number;
  remainingToGoal: number;
};

type NameRow = {
  id: string;
  display_name: string | null;
  first_name: string | null;
  last_name: string | null;
};

export function publicName(row: NameRow | null | undefined): string {
  if (!row) return "Member";
  const display = row.display_name?.trim();
  if (display) return display;
  const full = [row.first_name, row.last_name].filter(Boolean).join(" ").trim();
  return full || "Member";
}

export async function awardSharePoints(input: {
  userId: string;
  newsId: string;
  newsSlug: string;
  network: string;
}): Promise<ShareAwardResult> {
  const dailyLimit = dailyPointLimit();
  if (!isNewsShareNetwork(input.network)) {
    return {
      awarded: false,
      reason: "invalid_network",
      points: 0,
      total: 0,
      daily: 0,
      dailyLimit,
      remainingToGoal: NEWS_SHARE_GOAL,
    };
  }
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("award_news_share_points", {
    p_user_id: input.userId,
    p_news_id: input.newsId,
    p_news_slug: input.newsSlug,
    p_network: input.network,
    p_daily_limit: dailyLimit,
    p_goal: NEWS_SHARE_GOAL,
  });
  if (error) throw new Error("award_failed");
  const row = (data ?? {}) as Record<string, unknown>;
  const total = Number(row.total ?? 0);
  return {
    awarded: row.awarded === true,
    reason: typeof row.reason === "string" ? row.reason : "award_failed",
    points: row.awarded === true ? NEWS_SHARE_POINTS : 0,
    total,
    daily: Number(row.daily ?? 0),
    dailyLimit,
    remainingToGoal: Math.max(0, NEWS_SHARE_GOAL - total),
  };
}

async function totalsByUser(): Promise<Map<string, { points: number; lastAt: string }>> {
  const admin = createAdminClient();
  const totals = new Map<string, { points: number; lastAt: string }>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("news_share_events")
      .select("user_id, points, created_at")
      .order("created_at", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error("leaderboard_failed");
    const rows = data ?? [];
    for (const row of rows) {
      const userId = String(row.user_id);
      const current = totals.get(userId) ?? { points: 0, lastAt: String(row.created_at) };
      current.points += Number(row.points) || 0;
      current.lastAt = String(row.created_at);
      totals.set(userId, current);
    }
    if (rows.length < 1000) break;
  }
  return totals;
}

export async function loadLeaderboard(limit = 50) {
  const totals = await totalsByUser();
  const ranked = [...totals.entries()]
    .map(([userId, value]) => ({ userId, points: value.points, lastAt: value.lastAt }))
    .sort((a, b) => b.points - a.points || a.lastAt.localeCompare(b.lastAt) || a.userId.localeCompare(b.userId));
  const top = ranked.slice(0, limit);
  const admin = createAdminClient();
  const ids = top.map((row) => row.userId);
  const names = new Map<string, string>();
  if (ids.length) {
    const { data } = await admin
      .from("dashboard_users")
      .select("id, display_name, first_name, last_name")
      .in("id", ids);
    for (const row of (data ?? []) as NameRow[]) names.set(row.id, publicName(row));
  }
  const avatars = new Map<string, string | null>();
  if (ids.length) {
    const { data: profiles } = await admin.from("profiles").select("id, avatar_url").in("id", ids);
    for (const row of profiles ?? []) {
      const avatar = typeof row.avatar_url === "string" && row.avatar_url.trim() ? row.avatar_url.trim() : null;
      avatars.set(String(row.id), avatar);
    }
  }
  return top.map((row, index) => ({
    rank: index + 1,
    userId: row.userId,
    name: names.get(row.userId) ?? "Member",
    points: row.points,
    avatarUrl: avatars.get(row.userId) ?? null,
  }));
}

export async function loadUserStanding(userId: string) {
  const totals = await totalsByUser();
  const ranked = [...totals.entries()]
    .map(([id, value]) => ({ userId: id, points: value.points, lastAt: value.lastAt }))
    .sort((a, b) => b.points - a.points || a.lastAt.localeCompare(b.lastAt) || a.userId.localeCompare(b.userId));
  const index = ranked.findIndex((row) => row.userId === userId);
  const points = index >= 0 ? ranked[index].points : 0;
  const dailyLimit = dailyPointLimit();
  const admin = createAdminClient();
  const start = new Date();
  const utcStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())).toISOString();
  const { data } = await admin
    .from("news_share_events")
    .select("points")
    .eq("user_id", userId)
    .gte("created_at", utcStart);
  const daily = (data ?? []).reduce((sum, row) => sum + (Number(row.points) || 0), 0);
  const { data: winner } = await admin
    .from("news_share_winner")
    .select("user_id, points, reached_at")
    .eq("id", 1)
    .maybeSingle();
  return {
    points,
    rank: index >= 0 ? index + 1 : null,
    remainingToGoal: Math.max(0, NEWS_SHARE_GOAL - points),
    goal: NEWS_SHARE_GOAL,
    daily,
    dailyLimit,
    winner: winner
      ? { userId: String(winner.user_id), points: Number(winner.points), reachedAt: String(winner.reached_at) }
      : null,
  };
}

export async function loadAdminNewsReport() {
  const admin = createAdminClient();
  const leaderboard = await loadLeaderboard(100);
  const { data: events, error } = await admin
    .from("news_share_events")
    .select("id, user_id, news_slug, network, points, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error("history_failed");
  const ids = [...new Set((events ?? []).map((row) => String(row.user_id)))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data } = await admin
      .from("dashboard_users")
      .select("id, display_name, first_name, last_name")
      .in("id", ids);
    for (const row of (data ?? []) as NameRow[]) names.set(row.id, publicName(row));
  }
  const { data: winner } = await admin
    .from("news_share_winner")
    .select("user_id, points, reached_at")
    .eq("id", 1)
    .maybeSingle();
  let winnerName: string | null = null;
  if (winner?.user_id) {
    const { data: person } = await admin
      .from("dashboard_users")
      .select("id, display_name, first_name, last_name")
      .eq("id", winner.user_id)
      .maybeSingle();
    winnerName = publicName(person as NameRow | null);
  }
  return {
    leaderboard,
    history: (events ?? []).map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      name: names.get(String(row.user_id)) ?? "Member",
      newsSlug: String(row.news_slug),
      network: String(row.network) as NewsShareNetwork,
      points: Number(row.points),
      createdAt: String(row.created_at),
    })),
    winner: winner
      ? {
          userId: String(winner.user_id),
          name: winnerName ?? "Member",
          points: Number(winner.points),
          reachedAt: String(winner.reached_at),
        }
      : null,
  };
}
