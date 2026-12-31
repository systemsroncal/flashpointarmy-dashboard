import { DashboardLanding } from "@/components/dashboard/home/DashboardLanding";
import { loadDashboardHome } from "@/lib/dashboard/load-dashboard-home";
import { loadUserRoleNames } from "@/lib/auth/user-roles";
import { requireServerUser } from "@/lib/auth/server-session";
import { createAdminClient, hasSupabaseAdminEnv } from "@/utils/supabase/admin";
import { Inter, Noto_Serif, Poppins, Roboto } from "next/font/google";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-home-inter" });
const poppins = Poppins({
  weight: ["500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-home-poppins",
});
const roboto = Roboto({
  weight: ["400", "500", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-home-roboto",
});
const notoSerif = Noto_Serif({
  weight: ["900"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-home-serif",
});
const fontClass = [inter, poppins, roboto, notoSerif].map((font) => font.variable).join(" ");

export const dynamic = "force-dynamic";

export default async function DashboardHomeLandingPage() {
  const { supabase, user } = await requireServerUser();
  const admin = hasSupabaseAdminEnv() ? createAdminClient() : supabase;
  const roles = await loadUserRoleNames(supabase, user.id);
  const data = await loadDashboardHome(admin, user.id, roles);
  return <DashboardLanding data={data} fontClass={fontClass} />;
}
