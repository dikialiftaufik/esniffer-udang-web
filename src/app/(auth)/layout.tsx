import { IBM_Plex_Sans } from "next/font/google";
import { AuthProvider } from "../../features/auth/client/AuthProvider";

const plex = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

/**
 * Shell autentikasi: latar terang, font, dan konten saja.
 * Halaman login tidak mewarisi header/navigasi/footer dashboard.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${plex.className} flex min-h-dvh flex-col bg-slate-200 text-slate-900 [color-scheme:light] lg:p-4`}
    >
      <AuthProvider>
        <a
          href="#konten-utama"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-sm focus:text-white"
        >
          Lewati ke konten utama
        </a>

        <main id="konten-utama" className="flex flex-1 flex-col">
          {children}
        </main>
      </AuthProvider>
    </div>
  );
}
