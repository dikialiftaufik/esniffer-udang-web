import AppHeader from "../../components/shell/AppHeader";
import Footer from "../../components/shell/Footer";
import { AuthProvider } from "../../features/auth/client/AuthProvider";

/** Shell dashboard: latar, provider autentikasi, header, konten, dan footer. */
export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-[#1e3a8a] to-indigo-950 flex flex-col relative overflow-hidden">
      {/* Background Orbs dikembalikan ke posisi absolute */}
      <div className="absolute top-0 left-20 w-96 h-96 bg-blue-500 rounded-full mix-blend-screen filter blur-[120px] opacity-40 animate-pulse pointer-events-none z-0"></div>
      <div className="absolute bottom-10 right-20 w-96 h-96 bg-cyan-400 rounded-full mix-blend-screen filter blur-[120px] opacity-20 pointer-events-none z-0"></div>

      <AuthProvider>
        <div className="relative z-10 flex flex-col min-h-screen p-4 md:p-8 max-w-[1440px] mx-auto w-full gap-6">
          <a
            href="#konten-utama"
            className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-cyan-600 focus:text-white focus:font-mono focus:text-xs"
          >
            Lewati ke konten utama
          </a>

          <AppHeader />

          <main id="konten-utama" className="flex-1 w-full flex flex-col gap-6">
            {children}
          </main>

          <Footer />
        </div>
      </AuthProvider>
    </div>
  );
}
