import { NextResponse } from "next/server";
import { requireMobilizeRead } from "@/lib/mobilize/mobilize-api";

export async function GET() {
  const auth = await requireMobilizeRead();
  if (auth instanceof NextResponse) return auth;
  if (!auth.roleNames.includes("super_admin") && !auth.roleNames.includes("admin")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { data: rows, error } = await auth.admin
    .from("mobilize_leader_terms_acceptances")
    .select("id, user_id, group_id, terms_version, accepted_at")
    .order("accepted_at", { ascending: false })
    .limit(500);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const list = rows ?? [];
  const userIds = [...new Set(list.map((row) => row.user_id as string))];
  const groupIds = [...new Set(list.map((row) => row.group_id as string))];

  const [usersRes, groupsRes] = await Promise.all([
    userIds.length
      ? auth.admin
          .from("dashboard_users")
          .select("id, email, display_name, first_name, last_name")
          .in("id", userIds)
      : Promise.resolve({ data: [] }),
    groupIds.length
      ? auth.admin.from("mobilize_groups").select("id, name").in("id", groupIds)
      : Promise.resolve({ data: [] }),
  ]);

  const users = new Map(
    (usersRes.data ?? []).map((row) => {
      const r = row as {
        id: string;
        email?: string | null;
        display_name?: string | null;
        first_name?: string | null;
        last_name?: string | null;
      };
      const name =
        r.display_name?.trim() ||
        [r.first_name, r.last_name].filter(Boolean).join(" ").trim() ||
        r.email ||
        "Member";
      return [r.id, { name, email: r.email ?? "" }] as const;
    })
  );
  const groups = new Map(
    (groupsRes.data ?? []).map((row) => [row.id as string, String(row.name ?? "Group")])
  );

  return NextResponse.json({
    acceptances: list.map((row) => {
      const user = users.get(row.user_id as string);
      return {
        id: row.id,
        user_id: row.user_id,
        user_name: user?.name ?? "Member",
        user_email: user?.email ?? "",
        group_id: row.group_id,
        group_name: groups.get(row.group_id as string) ?? "Group",
        terms_version: row.terms_version,
        accepted_at: row.accepted_at,
      };
    }),
  });
}
