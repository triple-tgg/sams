"use client";

/** My Work (plan step 3): a technician's own flights, roster and requests · mobile first · ?ack= &openShift= */
import { Suspense } from "react";
import { RosterProvider } from "@/components/roster";
import { MyWorkView } from "./_shared/MyWorkView";

export default function Page() {
  return (
    <Suspense>
      <RosterProvider>
        <MyWorkView />
      </RosterProvider>
    </Suspense>
  );
}
