import {
  MOBILIZE_CHAPTERS_HREF,
  MOBILIZE_HOME_HREF,
  MOBILIZE_MY_CHAPTERS_HREF,
  MOBILIZE_PREFIX,
} from "@/lib/mobilize/mobilize-nav-config";

/** Facebook-style mobile title bar (hamburger + title) for primary Mobilize hubs. */
export function resolveMobilizeMobileHeaderTitle(pathname: string): string | null {
  if (pathname === MOBILIZE_HOME_HREF || pathname === MOBILIZE_PREFIX) {
    return "Feed";
  }
  if (pathname === MOBILIZE_CHAPTERS_HREF) {
    return "Chapters & Groups";
  }
  if (pathname === MOBILIZE_MY_CHAPTERS_HREF) {
    return "My FP Life Groups";
  }
  return null;
}

export function isMobilizeMobileTitleHeaderPage(pathname: string): boolean {
  return resolveMobilizeMobileHeaderTitle(pathname) !== null;
}

/** Member profile or group detail — transparent hero AppBar overlays the cover. */
export function isMobilizeCoverHeroPath(pathname: string): boolean {
  const profilePrefix = `${MOBILIZE_PREFIX}/profile/`;
  if (pathname.startsWith(profilePrefix)) {
    return pathname.length > profilePrefix.length;
  }
  const groupPrefix = `${MOBILIZE_PREFIX}/groups/`;
  if (pathname.startsWith(groupPrefix)) {
    const rest = pathname.slice(groupPrefix.length).replace(/\/$/, "");
    // Group profile only. Nested routes such as /groups/:id/groups keep the solid header.
    return rest.length > 0 && !rest.includes("/");
  }
  return false;
}