import { NewsFeed } from "@/components/news/NewsFeed";
import { loadDashboardUser } from "@/lib/auth/dashboard-user";
import { requireServerUser } from "@/lib/auth/server-session";
import { loadNewsList, NEWS_SHARE_GOAL } from "@/lib/news/fptn-news";
import { loadLeaderboard, loadUserStanding } from "@/lib/news/share-points";
import { Noto_Serif } from "next/font/google";

const newsTitle = Noto_Serif({
  weight: ["800", "900"],
  subsets: ["latin"],
  display: "swap",
});

export const dynamic = "force-dynamic";

export default async function NewsPage() {
  const { supabase, user } = await requireServerUser();
  const [list, standing, leaders, profile] = await Promise.all([
    loadNewsList(1, 20),
    loadUserStanding(user.id),
    loadLeaderboard(5),
    loadDashboardUser(supabase, user.id),
  ]);
  const firstName =
    profile?.first_name?.trim() ||
    profile?.display_name?.trim()?.split(/\s+/)[0] ||
    "friend";

  return (
    <NewsFeed
      initial={list}
      leaders={leaders}
      firstName={firstName}
      avatarUrl={profile?.avatar_url ?? null}
      points={standing.points}
      goal={NEWS_SHARE_GOAL}
      titleFontClass={newsTitle.className}
    />
  );
}
