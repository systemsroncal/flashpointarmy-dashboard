import { createAdminClient, hasSupabaseAdminEnv } from "@/utils/supabase/admin";
import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Read-only audience for the FPTN newsletter server.
 *
 * Client IP: Nginx sets `X-Real-IP` from `$remote_addr`, which replaces any
 * value the caller sent. `X-Forwarded-For` is ignored because Nginx appends to
 * it and a caller can prepend a fake address. Node listens only on 127.0.0.1,
 * so the public internet cannot reach this process and supply its own
 * `X-Real-IP`. HTTPS is required via `X-Forwarded-Proto`, which the TLS server
 * block sets and the caller cannot override.
 */

const ALLOWED_IPS = new Set(["162.35.190.195"]);
const MAX_LIMIT = 500;
const RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60_000;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROLE_PRIORITY = ["super_admin", "admin", "sub_admin", "local_leader", "member"] as const;

const hits = new Map<string, number[]>();

type UserRow = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  primary_chapter_id: string | null;
  created_at: string;
  updated_at: string;
};

function json(body: unknown, status: number, extra?: Record<string, string>) {
  const headers = new Headers(extra);
  headers.set("Cache-Control", "no-store");
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new NextResponse(JSON.stringify(body), { status, headers });
}

function logAccess(ip: string, status: number, rows: number) {
  console.info(
    JSON.stringify({
      ts: new Date().toISOString(),
      route: "newsletter-audience",
      ip,
      status,
      rows,
    })
  );
}

function clientIp(req: Request): string {
  const real = req.headers.get("x-real-ip")?.trim() ?? "";
  if (!real || real.includes(",")) return "";
  return real;
}

function isHttps(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() ?? "";
  return proto === "https";
}

function secretsMatch(presented: string, expected: string): boolean {
  const left = createHash("sha256").update(presented).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

function bearer(req: Request): string {
  const header = req.headers.get("authorization")?.trim() ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) return "";
  return header.slice(7).trim();
}

function rateOk(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 2000) {
    for (const [bucket, stamps] of hits) {
      const kept = stamps.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (!kept.length) hits.delete(bucket);
      else hits.set(bucket, kept);
    }
  }
  return true;
}

function pickRole(names: string[]): string | null {
  for (const role of ROLE_PRIORITY) {
    if (names.includes(role)) return role;
  }
  return names[0] ?? null;
}

function parseLimit(raw: string | null): number | null {
  if (raw === null || raw === "") return MAX_LIMIT;
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > MAX_LIMIT) return null;
  return value;
}

function parseCursor(raw: string | null): { updatedAt: string; id: string } | null | "invalid" {
  if (raw === null || raw === "") return null;
  const splitAt = raw.lastIndexOf("|");
  if (splitAt <= 0) return "invalid";
  const updatedAt = raw.slice(0, splitAt);
  const id = raw.slice(splitAt + 1);
  if (!UUID_RE.test(id) || Number.isNaN(Date.parse(updatedAt))) return "invalid";
  return { updatedAt, id };
}

let confirmedCache: { at: number; ids: Set<string> } | null = null;

async function confirmedUserIds(): Promise<Set<string>> {
  if (confirmedCache && Date.now() - confirmedCache.at < RATE_WINDOW_MS) {
    return confirmedCache.ids;
  }
  const admin = createAdminClient();
  const ids = new Set<string>();
  for (let page = 1; page <= 40; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("auth list failed");
    const users = data?.users ?? [];
    for (const user of users) {
      if (user.email_confirmed_at && user.id) ids.add(user.id);
    }
    if (users.length < 1000) break;
  }
  confirmedCache = { at: Date.now(), ids };
  return ids;
}

async function audienceCounts(admin: ReturnType<typeof createAdminClient>) {
  const { count: total, error: totalErr } = await admin
    .from("dashboard_users")
    .select("id", { count: "exact", head: true })
    .not("email", "is", null)
    .neq("email", "");
  if (totalErr) throw new Error("count failed");

  const leaderIds = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("user_roles")
      .select("user_id, roles!inner(name)")
      .eq("roles.name", "local_leader")
      .range(from, from + 999);
    if (error) throw new Error("leader roles failed");
    const rows = data ?? [];
    for (const row of rows) leaderIds.add(String((row as { user_id: string }).user_id));
    if (rows.length < 1000) break;
  }
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("chapter_leaders")
      .select("user_id")
      .range(from, from + 999);
    if (error) throw new Error("chapter leaders failed");
    const rows = data ?? [];
    for (const row of rows) leaderIds.add(String((row as { user_id: string }).user_id));
    if (rows.length < 1000) break;
  }

  let leaders = 0;
  const ids = [...leaderIds];
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    const { count, error } = await admin
      .from("dashboard_users")
      .select("id", { count: "exact", head: true })
      .in("id", chunk)
      .not("email", "is", null)
      .neq("email", "");
    if (error) throw new Error("leader count failed");
    leaders += count ?? 0;
  }

  return {
    total: total ?? 0,
    leaders,
    members: Math.max(0, (total ?? 0) - leaders),
  };
}

async function loadPage(
  admin: ReturnType<typeof createAdminClient>,
  limit: number,
  cursor: { updatedAt: string; id: string } | null
): Promise<UserRow[]> {
  let query = admin
    .from("dashboard_users")
    .select("id, email, first_name, last_name, display_name, primary_chapter_id, created_at, updated_at")
    .not("email", "is", null)
    .neq("email", "")
    .order("updated_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(limit);
  if (cursor) {
    const ts = `"${cursor.updatedAt}"`;
    query = query.or(`updated_at.gt.${ts},and(updated_at.eq.${ts},id.gt.${cursor.id})`);
  }
  const { data, error } = await query;
  if (error) throw new Error("page failed");
  return (data ?? []) as UserRow[];
}

export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!isHttps(req) || !ALLOWED_IPS.has(ip)) {
    logAccess(ip || "unknown", 403, 0);
    return json({ error: "Forbidden." }, 403);
  }
  if (!rateOk(`ip:${ip}`)) {
    logAccess(ip, 429, 0);
    return json({ error: "Too many requests." }, 429);
  }

  const expected = process.env.NEWSLETTER_AUDIENCE_SECRET?.trim() ?? "";
  const presented = bearer(req);
  if (!expected || !presented || !secretsMatch(presented, expected)) {
    logAccess(ip, 401, 0);
    return json({ error: "Unauthorized." }, 401);
  }
  const tokenKey = createHash("sha256").update(expected).digest("hex");
  if (!rateOk(`token:${tokenKey}`)) {
    logAccess(ip, 429, 0);
    return json({ error: "Too many requests." }, 429);
  }

  const url = new URL(req.url);
  const limit = parseLimit(url.searchParams.get("limit"));
  if (limit === null) {
    logAccess(ip, 400, 0);
    return json({ error: "limit must be an integer from 1 to 500." }, 400);
  }
  const cursor = parseCursor(url.searchParams.get("cursor"));
  if (cursor === "invalid") {
    logAccess(ip, 400, 0);
    return json({ error: "Invalid cursor." }, 400);
  }
  if (!hasSupabaseAdminEnv()) {
    logAccess(ip, 503, 0);
    return json({ error: "Service unavailable." }, 503);
  }

  try {
    const admin = createAdminClient();
    const [counts, page, confirmed] = await Promise.all([
      audienceCounts(admin),
      loadPage(admin, limit, cursor),
      confirmedUserIds(),
    ]);
    const ids = page.map((row) => row.id);
    const roleNames = new Map<string, string[]>();
    const chapterLeaderIds = new Set<string>();
    for (let i = 0; i < ids.length; i += 150) {
      const chunk = ids.slice(i, i + 150);
      const [{ data: roleRows, error: roleErr }, { data: leaderRows, error: leaderErr }] = await Promise.all([
        admin.from("user_roles").select("user_id, roles(name)").in("user_id", chunk),
        admin.from("chapter_leaders").select("user_id").in("user_id", chunk),
      ]);
      if (roleErr || leaderErr) throw new Error("role lookup failed");
      for (const row of roleRows ?? []) {
        const userId = String((row as { user_id: string }).user_id);
        const name = (row as { roles: { name?: string } | null }).roles?.name;
        if (!name) continue;
        const list = roleNames.get(userId) ?? [];
        list.push(name);
        roleNames.set(userId, list);
      }
      for (const row of leaderRows ?? []) {
        chapterLeaderIds.add(String((row as { user_id: string }).user_id));
      }
    }

    const chapterIds = [...new Set(page.map((row) => row.primary_chapter_id).filter(Boolean))] as string[];
    const chapterNames = new Map<string, string>();
    for (let i = 0; i < chapterIds.length; i += 150) {
      const chunk = chapterIds.slice(i, i + 150);
      const { data, error } = await admin.from("chapters").select("id, name").in("id", chunk);
      if (error) throw new Error("chapter lookup failed");
      for (const row of data ?? []) {
        chapterNames.set(String((row as { id: string }).id), String((row as { name: string }).name ?? ""));
      }
    }

    const contacts = page
      .filter((row) => row.email.trim().length > 0)
      .map((row) => {
        const names = roleNames.get(row.id) ?? [];
        const isLeader = names.includes("local_leader") || chapterLeaderIds.has(row.id);
        const chapterId = row.primary_chapter_id;
        return {
          id: row.id,
          email: row.email.trim(),
          first_name: row.first_name,
          last_name: row.last_name,
          display_name: row.display_name,
          audience_tag: isLeader ? "leader" : "member",
          role: pickRole(names),
          chapter_id: chapterId,
          chapter_name: chapterId ? chapterNames.get(chapterId) ?? null : null,
          created_at: row.created_at,
          updated_at: row.updated_at,
          email_verified: confirmed.has(row.id),
        };
      });

    const last = page.at(-1);
    const nextCursor = page.length === limit && last ? `${last.updated_at}|${last.id}` : null;
    logAccess(ip, 200, contacts.length);
    return json({ contacts, next_cursor: nextCursor, counts }, 200);
  } catch {
    logAccess(ip, 503, 0);
    return json({ error: "Service unavailable." }, 503);
  }
}

function methodNotAllowed() {
  return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
}

export function POST() {
  return methodNotAllowed();
}
export function PUT() {
  return methodNotAllowed();
}
export function PATCH() {
  return methodNotAllowed();
}
export function DELETE() {
  return methodNotAllowed();
}
export function HEAD() {
  return methodNotAllowed();
}
export function OPTIONS() {
  return methodNotAllowed();
}
