import { Suspense } from "react";
import NewBatchPage from "../../../../features/batches/pages/NewBatchPage.tsx";

/** `useSearchParams` di halaman statis butuh batas Suspense saat build. */
export default function Page() {
  return (
    <Suspense>
      <NewBatchPage />
    </Suspense>
  );
}
