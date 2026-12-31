import type { SupabaseClient } from "@supabase/supabase-js";
import { loadNewsList, type FptnNewsArticle } from "@/lib/news/fptn-news";
import {
  computeJourneyProgressPercent,
  loadMemberOnboardingSnapshot,
  type MemberOnboardingSnapshot,
} from "@/lib/onboarding/member-onboarding-status";
import {
  coachMeetingStepDisplay,
  firstMissionStepDisplay,
  firstMissionStepTitle,
} from "@/lib/onboarding/onboarding-step-display";
import { fetchMobilizeEventsInRange } from "@/lib/mobilize/fetch-mobilize-calendar-events";
import { loadMobilizeHomeFeed } from "@/lib/mobilize/social/load-home-feed";
import type { FeedPostCategory, UnifiedFeedPost } from "@/lib/mobilize/social/feed-types";
import { resolveMobilizeAuthors } from "@/lib/mobilize/social/resolve-authors";
import {
  loadCommunityActivityFeed,
  type CommunityActivityFeedRow,
} from "@/lib/community/community-activity-feed";
import { scrubPrivacyNamesInText } from "@/lib/user/format-privacy-name";

/** All home dates are shown in Central Time so server and browser render the same text. */
const HOME_TIME_ZONE = "America/Chicago";
const EVENTS_LIMIT = 8;
const EVENTS_WINDOW_DAYS = 90;
const ACTIVITY_LIMIT = 9;
const NEWS_LIMIT = 8;

export type HomeGroupCard = {
  id: string;
  name: string;
  state: string | null;
  memberCount: number;
  isLeader: boolean;
};

export type HomeGatheringCard = {
  id: string;
  title: string;
  dateLine: string;
  timeLine: string;
  imageUrl: string | null;
};

export type HomeGroupEvent = {
  id: string;
  title: string;
  month: string;
  day: string;
  dateLine: string;
  groupName: string | null;
};

export type HomeActivityRow = {
  id: string;
  name: string | null;
  action: string;
  avatarUrl: string | null;
  ago: string;
};

export type HomeMapState = { churches: number; newestName: string; newestCity: string };

export type HomeMapData = {
  /** Approved churches keyed by two-letter state code. */
  states: Record<string, HomeMapState>;
  /** National count, as on the national map. Null when it could not be loaded. */
  upcomingEvents: number | null;
};

export type HomeJourney = {
  rankLabel: string;
  stepNumber: 1 | 2 | 3;
  stepTitle: string;
  stepStatus: string;
  href: string;
  percent: number;
};

export type DashboardHomeData = {
  firstName: string;
  greeting: string;
  journey: HomeJourney;
  primaryGroup: HomeGroupCard | null;
  groupCount: number;
  prayerRequests72h: number;
  featuredGathering: HomeGatheringCard | null;
  news: FptnNewsArticle[];
  upcomingEvents: HomeGroupEvent[];
  /** Null when the churches could not be loaded. */
  map: HomeMapData | null;
  activity: HomeActivityRow[];
  posts: UnifiedFeedPost[];
  followingPosts: UnifiedFeedPost[];
  groupPosts: UnifiedFeedPost[];
};

function greetingName(profile: { first_name?: string | null; display_name?: string | null } | null): string {
  return (
    profile?.first_name?.trim() ||
    profile?.display_name?.trim()?.split(/\s+/)[0] ||
    "friend"
  );
}

function formatIn(value: string | Date, options: Intl.DateTimeFormatOptions, timeZone = HOME_TIME_ZONE): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone, ...options }).format(date);
}

function shortHour(value: string, timeZone: string): string {
  return formatIn(value, { hour: "numeric", minute: "2-digit" }, timeZone).replace(":00", "").replace(/\s/g, "");
}

function currentGreeting(): string {
  const hour = Number(formatIn(new Date(), { hour: "numeric", hourCycle: "h23" }));
  if (hour < 12) return "Good morning";
  return hour < 18 ? "Good afternoon" : "Good evening";
}

function timeAgo(value: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

function buildJourney(snapshot: MemberOnboardingSnapshot | null): HomeJourney {
  const percent = snapshot ? Math.round(computeJourneyProgressPercent(snapshot)) : 0;
  const rankLabel = snapshot?.rankLabel ?? "Recruit";
  if (!snapshot || snapshot.training !== "completed") {
    return {
      rankLabel,
      stepNumber: 1,
      stepTitle: "Complete Biblical Citizenship",
      // Same wording as the sidebar's My Journey.
      stepStatus: "In Progress",
      href: "/dashboard/training",
      percent,
    };
  }
  if (snapshot.coachMeeting !== "completed") {
    return {
      rankLabel,
      stepNumber: 2,
      stepTitle: "Watch Mission Briefing",
      stepStatus: coachMeetingStepDisplay(snapshot.coachMeeting, snapshot.rankAudience).label,
      href: "/dashboard/training/mission-briefing",
      percent,
    };
  }
  return {
    rankLabel,
    stepNumber: 3,
    stepTitle: firstMissionStepTitle(),
    stepStatus: firstMissionStepDisplay(snapshot.firstMission, snapshot.rankAudience).label,
    href: "/dashboard/missions",
    percent,
  };
}

/** Splits "Maria P. joined Group" into the bold name and the grey action. */
function activityText(row: CommunityActivityFeedRow): { name: string | null; action: string } {
  let title = row.title.trim();
  if (/^New member registered$/i.test(title)) {
    title = `${row.subtitle?.trim() || "A member"} joined FlashPoint Army!`;
  }
  title = title
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .replace(/\bcompleted a session\b/i, "completed a lesson");
  const clean = scrubPrivacyNamesInText(title);
  const match = clean.match(/^([\p{L}'-]+\s\p{L}\.)\s+(.+)$/u) ?? clean.match(/^(.{1,40}?)\s+((?:was|registered|joined|requested|completed|finished|granted|posted|shared|created|started|became)\b.*)$/iu);
  return match ? { name: match[1], action: match[2] } : { name: null, action: clean };
}

async function loadActivity(admin: SupabaseClient): Promise<HomeActivityRow[]> {
  const rows = await loadCommunityActivityFeed(admin, ACTIVITY_LIMIT);
  const authors = await resolveMobilizeAuthors(
    admin,
    rows.map((row) => row.actor_user_id).filter((id): id is string => Boolean(id))
  );
  return rows.map((row) => ({
    id: row.id,
    ...activityText(row),
    avatarUrl: row.actor_user_id ? (authors.get(row.actor_user_id)?.avatar_url ?? null) : null,
    ago: timeAgo(row.created_at),
  }));
}

const CHAPTERS_PAGE = 1000;

/** Everything the map dialog shows, so it never depends on a query from the browser. */
async function loadMapData(admin: SupabaseClient): Promise<HomeMapData> {
  const loadStates = async () => {
    const states: Record<string, HomeMapState> = {};
    for (let from = 0; ; from += CHAPTERS_PAGE) {
      const { data, error } = await admin
        .from("chapters")
        .select("id, state, name, city")
        .eq("status", "approved")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, from + CHAPTERS_PAGE - 1);
      if (error) throw new Error(error.message);
      for (const row of data ?? []) {
        const code = String(row.state ?? "").trim().toUpperCase().slice(0, 2);
        if (code.length !== 2) continue;
        // Newest first: the first row of each state is its newest church.
        states[code] ??= { churches: 0, newestName: row.name || "—", newestCity: row.city || "—" };
        states[code].churches += 1;
      }
      if ((data ?? []).length < CHAPTERS_PAGE) return states;
    }
  };
  const [states, events] = await Promise.all([
    loadStates(),
    admin.from("gatherings").select("id", { count: "exact", head: true }).gt("starts_at", new Date().toISOString()),
  ]);
  return { states, upcomingEvents: events.error ? null : (events.count ?? 0) };
}

/** `post_category` only exists after migration 108; without it posts simply show no badge. */
async function loadPostCategories(
  admin: SupabaseClient,
  posts: UnifiedFeedPost[]
): Promise<Map<string, FeedPostCategory>> {
  const ids = [
    ...new Set(
      posts
        .filter((post) => post.kind === "group_message")
        .map((post) => post.message_id)
        .filter((id): id is string => Boolean(id))
    ),
  ];
  if (!ids.length) return new Map();
  const { data, error } = await admin
    .from("mobilize_group_messages")
    .select("id, post_category")
    .in("id", ids)
    .not("post_category", "is", null);
  if (error) return new Map();
  return new Map((data ?? []).map((row) => [row.id as string, row.post_category as FeedPostCategory]));
}

export async function loadDashboardHome(
  admin: SupabaseClient,
  userId: string,
  roleNames: string[]
): Promise<DashboardHomeData> {
  const [{ data: profile }, memberships, snapshot, news, gatherings, activity, map] = await Promise.all([
    admin.from("dashboard_users").select("first_name, display_name").eq("id", userId).maybeSingle(),
    admin
      .from("mobilize_group_members")
      .select("group_id, member_role, created_at, membership_status")
      .eq("user_id", userId)
      .eq("membership_status", "approved")
      .order("created_at", { ascending: true }),
    loadMemberOnboardingSnapshot(admin, userId, roleNames).catch(() => null),
    loadNewsList(1, NEWS_LIMIT).catch(() => null),
    admin
      .from("gatherings")
      .select("id, title, starts_at, featured_image_url")
      .eq("status", "published")
      .gte("starts_at", new Date().toISOString())
      .order("starts_at", { ascending: true })
      .limit(1),
    loadActivity(admin).catch(() => []),
    loadMapData(admin).catch((error): HomeMapData | null => {
      console.error("[dashboard-home] map failed", error);
      return null;
    }),
  ]);

  const rows = memberships.data ?? [];
  const leader = rows.find((row) => row.member_role === "leader") ?? rows[0] ?? null;
  let primaryGroup: HomeGroupCard | null = null;
  if (leader?.group_id) {
    const { data: group } = await admin
      .from("mobilize_groups")
      .select("id, name, region_code")
      .eq("id", leader.group_id)
      .maybeSingle();
    const { count } = await admin
      .from("mobilize_group_members")
      .select("id", { count: "exact", head: true })
      .eq("group_id", leader.group_id)
      .eq("membership_status", "approved");
    if (group) {
      primaryGroup = {
        id: group.id as string,
        name: (group.name as string) || "Life group",
        state: (group.region_code as string | null) ?? null,
        memberCount: count ?? 0,
        isLeader: leader.member_role === "leader",
      };
    }
  }

  const groupIds = rows.map((row) => row.group_id as string).filter(Boolean);
  const since = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
  let prayerRequests72h = 0;
  if (groupIds.length > 0) {
    const { count, error } = await admin
      .from("mobilize_group_messages")
      .select("id", { count: "exact", head: true })
      .in("group_id", groupIds)
      .eq("post_category", "prayer_request")
      .gte("created_at", since);
    if (!error) prayerRequests72h = count ?? 0;
  }

  // Same source and visibility as /dashboard/mobilize/activities ("All"): public events + my groups.
  const now = Date.now();
  const events = await fetchMobilizeEventsInRange(
    admin,
    userId,
    new Date(now).toISOString(),
    new Date(now + EVENTS_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    "all"
  ).catch((error) => {
    console.error("[dashboard-home] events failed", error);
    return [];
  });
  const upcomingEvents: HomeGroupEvent[] = events.slice(0, EVENTS_LIMIT).map((event) => ({
    id: event.id,
    title: event.title,
    month: formatIn(event.date_time, { month: "short" }).toUpperCase(),
    day: formatIn(event.date_time, { day: "numeric" }),
    dateLine: `${formatIn(event.date_time, { month: "short", day: "numeric", year: "numeric" })} · ${formatIn(event.date_time, { hour: "numeric", minute: "2-digit" })} (CT)`,
    groupName: event.group_name?.trim() || null,
  }));

  const gathering = gatherings.data?.[0];
  const featuredGathering: HomeGatheringCard | null = gathering
    ? {
        id: gathering.id as string,
        title: gathering.title as string,
        dateLine: formatIn(gathering.starts_at as string, { month: "long", day: "numeric" }),
        timeLine: `${shortHour(gathering.starts_at as string, "America/New_York")} ET | ${shortHour(gathering.starts_at as string, "America/Chicago")} CT`,
        imageUrl: (gathering.featured_image_url as string | null) ?? null,
      }
    : null;

  const [allFeed, followingFeed, groupFeed] = await Promise.all([
    loadMobilizeHomeFeed(admin, userId, 8, "for_you").catch(() => null),
    loadMobilizeHomeFeed(admin, userId, 8, "following").catch(() => null),
    loadMobilizeHomeFeed(admin, userId, 8, "groups").catch(() => null),
  ]);

  const feeds = [allFeed?.posts ?? [], followingFeed?.posts ?? [], groupFeed?.posts ?? []];
  const categories = await loadPostCategories(admin, feeds.flat());
  const [posts, followingPosts, groupPosts] = feeds.map((feed) =>
    feed.map((post) => ({
      ...post,
      post_category: (post.message_id && categories.get(post.message_id)) || null,
    }))
  );

  return {
    firstName: greetingName(profile),
    greeting: currentGreeting(),
    journey: buildJourney(snapshot),
    primaryGroup,
    groupCount: rows.length,
    prayerRequests72h,
    featuredGathering,
    news: news?.articles ?? [],
    upcomingEvents,
    map,
    activity,
    posts,
    followingPosts,
    groupPosts,
  };
}
