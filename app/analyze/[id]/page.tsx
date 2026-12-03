import { Suspense } from "react";
import AnalyzeView from "./AnalyzeView";

export default function AnalyzePage() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-muted">Loading…</p>}>
      <AnalyzeView />
    </Suspense>
  );
}
