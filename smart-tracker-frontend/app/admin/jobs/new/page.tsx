import type { Metadata } from "next";
import { JobCreate } from "@/components/admin/job-create";
import { PortalShell } from "@/components/portal-shell";

export const metadata: Metadata = { title: "สร้างงานแทนสาขา | PTEC" };

export default function AdminNewJobPage() {
  return (
    <PortalShell title="สร้างงานแทนสาขา">
      <JobCreate />
    </PortalShell>
  );
}
