import type { Metadata } from "next";
import { BranchJobCreate } from "@/components/admin/job-create";
import { PortalShell } from "@/components/portal-shell";

export const metadata: Metadata = { title: "แจ้งซ่อม | PTEC" };

export default function BranchNewJobPage() {
  return (
    <PortalShell title="แจ้งซ่อม">
      <BranchJobCreate />
    </PortalShell>
  );
}
