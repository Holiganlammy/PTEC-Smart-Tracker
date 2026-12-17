import { Suspense } from "react";
import type { Metadata } from "next";
import { JobRatingView } from "@/components/jobs/job-rating";
import { PortalShell } from "@/components/portal-shell";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "ประเมินผลงานผู้รับเหมา | PTEC" };

export default function JobRatingPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <PortalShell title="ประเมินผลงานผู้รับเหมา">
      <Suspense fallback={<RatingSkeleton />}>
        <JobRatingContent params={params} />
      </Suspense>
    </PortalShell>
  );
}

async function JobRatingContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <JobRatingView id={id} />;
}

function RatingSkeleton() {
  return (
    <div className="space-y-3 p-4">
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}
