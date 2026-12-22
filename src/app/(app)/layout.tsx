// Token v2 untuk dialog dan toast bersama yang juga dipakai halaman lama.
import "../(dashboard)/theme.css";
import SkipLink from "../../components/shell/SkipLink";
import { I18nProvider } from "../../client/i18n/I18nProvider";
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

      <I18nProvider>
      <AuthProvider>
        <div className="relative z-10 flex flex-col min-h-screen p-4 md:p-8 max-w-[1440px] mx-auto w-full gap-6">
          <SkipLink />

          <AppHeader />

          <main id="konten-utama" className="flex-1 w-full flex flex-col gap-6">
            {children}
          </main>

          <Footer />
        </div>
      </AuthProvider>
      </I18nProvider>
    </div>
  );
}
