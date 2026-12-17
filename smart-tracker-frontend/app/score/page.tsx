import type { Metadata } from "next";
import { PortalShell } from "@/components/portal-shell";
import { ScoreView } from "@/components/score/score-view";

export const metadata: Metadata = { title: "คะแนนของฉัน | PTEC" };

export default function ScorePage() {
  return (
    <PortalShell title="คะแนนของฉัน">
      <ScoreView />
    </PortalShell>
  );
}
