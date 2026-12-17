import { Suspense } from "react";
import type { Metadata } from "next";
import { JobWarrantyView } from "@/components/jobs/job-warranty";
import { PortalShell } from "@/components/portal-shell";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "ประกันงานซ่อม | PTEC" };

export default function JobWarrantyPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <PortalShell title="ประกันงานซ่อม">
      <Suspense fallback={<WarrantySkeleton />}>
        <JobWarrantyContent params={params} />
      </Suspense>
    </PortalShell>
  );
}

async function JobWarrantyContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <JobWarrantyView id={id} />;
}

function WarrantySkeleton() {
  return (
    <div className="space-y-3 p-4">
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}
