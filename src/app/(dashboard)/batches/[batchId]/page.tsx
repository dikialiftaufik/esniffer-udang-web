import { Suspense } from "react";
import BatchDetailPage from "../../../../features/batches/pages/BatchDetailPage.tsx";

/** `useSearchParams` butuh batas Suspense saat build. */
export default function Page() {
  return (
    <Suspense>
      <BatchDetailPage />
    </Suspense>
  );
}
