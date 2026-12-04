/**
 * Turn opaque auth or database failures into the reason a group leader
 * could not be added. Messages that already explain the cause are kept.
 */
export function explainGroupLeaderError(raw: string | null | undefined): string {
  const message = (raw ?? "").trim();
  const lower = message.toLowerCase();

  if (!message) {
    return "The group leader could not be saved. Confirm the person has a dashboard account, then try again.";
  }

  if (
    lower === "unauthorized" ||
    lower === "unauthorized." ||
    lower.includes("not authenticated") ||
    lower.includes("jwt") ||
    lower.includes("invalid token") ||
    lower.includes("session expired")
  ) {
    return "Your session is missing or expired. Sign in again, then add the group leader.";
  }

  if (
    lower === "forbidden" ||
    lower === "forbidden." ||
    lower === "not allowed" ||
    lower.includes("permission denied") ||
    lower.includes("row-level security") ||
    lower.includes("row level security")
  ) {
    return "This account cannot assign that group leader. A group leader, the group owner, the chapter owner, or a site admin must make the change.";
  }

  if (lower.includes("only admins can assign")) {
    return "Only a site admin can change this person's platform role. The group leader was not saved.";
  }

  return message;
}
