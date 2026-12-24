"use client";

import SessionResultPage from "../../../../../../features/batches/pages/SessionResultPage.tsx";
import SessionChart from "../../../../../../features/chambers/components/result/SessionChart";

// Perangkaian dua fitur dilakukan di route: fitur tidak saling mengimpor.
export default function Page() {
  return <SessionResultPage chart={SessionChart} />;
}
