import { CommunicationsNavTabs } from "@/components/dashboard/communications/CommunicationsNavTabs";
import { NotificationsAppClient } from "@/components/dashboard/notifications/NotificationsAppClient";
import {
  isChapterStaffRole,
  isElevatedRole,
  isMemberOrLeader,
  isSubAdminUser,
  loadUserRoleNames,
} from "@/lib/auth/user-roles";
import { requireServerUser } from "@/lib/auth/server-session";
import { Box } from "@mui/material";

export default async function NotificationsPageContent() {
  const { supabase, user } = await requireServerUser();

  const roleNames = await loadUserRoleNames(supabase, user.id);
  const canManage = roleNames.includes("admin") || roleNames.includes("super_admin");
  const canRemoveFromList = !(isMemberOrLeader(roleNames) && !isChapterStaffRole(roleNames));
  const showBroadcastNav = isElevatedRole(roleNames) || isSubAdminUser(roleNames);

  return (
    <Box
      sx={{
        width: "100%",
        boxSizing: "border-box",
        height: "auto",
        maxHeight: "none",
        overflow: "visible",
      }}
    >
      {showBroadcastNav && <CommunicationsNavTabs />}
      <NotificationsAppClient canManage={canManage} canRemoveFromList={canRemoveFromList} />
    </Box>
  );
}
