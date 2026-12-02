import { redirect } from "next/navigation";
import { getCurrentUserContext, isManagerRole } from "@/lib/permissions/auth";
import { LandingPage } from "@/features/landing/landing-page";

export const instant = false;

export default async function HomePage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return <LandingPage />;
  }
  if (isManagerRole(ctx.role)) {
    redirect("/dashboard");
  }
  redirect("/worker/attendance");
}
