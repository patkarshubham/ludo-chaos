import { Suspense } from "react";
import { LudoGame } from "@/components/LudoGame";

export default function HomePage() {
  return (
    <Suspense fallback={<div className="app-shell">Loading Ludo Chaos...</div>}>
      <LudoGame />
    </Suspense>
  );
}
