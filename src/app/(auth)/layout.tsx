import localFont from "next/font/local";
import { AuthProvider } from "../../features/auth/client/AuthProvider";

// Disimpan di repo (subset latin, variable 100–700, lisensi OFL di ./fonts)
// agar build tidak bergantung pada Google Fonts yang kadang gagal di CI.
const plex = localFont({
  src: "./fonts/ibm-plex-sans-latin.woff2",
  weight: "100 700",
  style: "normal",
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
