import { Suspense } from "react";
import BatchesPage from "../../../features/batches/pages/BatchesPage.tsx";

/** `useSearchParams` di halaman statis butuh batas Suspense saat build. */
export default function Page() {
  return (
    <Suspense>
      <BatchesPage />
    </Suspense>
  );
}
