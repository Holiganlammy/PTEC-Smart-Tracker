import type { Metadata } from "next";
import { HomeDashboard } from "@/components/home/home-dashboard";
import { PortalShell } from "@/components/portal-shell";

export const metadata: Metadata = { title: "หน้าหลัก | PTEC" };

export default function Home() {
  return (
    <PortalShell title="หน้าหลัก">
      <HomeDashboard />
    </PortalShell>
  );
}
