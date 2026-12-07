import { LoginArtwork } from "../components/LoginArtwork";
import { LoginForm } from "../components/LoginForm";

/**
 * Mobile-first: satu kolom yang boleh memanjang dan digulir. Bingkai muncul di
 * `lg`; di desktop landscape video adegan mengisi bingkai dari sisi kanan dan
 * memudar ke kiri, sementara formulir duduk di atasnya di sisi kiri.
 */
export default function LoginPage() {
  return (
    <div className="relative isolate flex flex-1 flex-col bg-slate-100 bg-linear-to-br from-teal-100/60 via-slate-100 via-40% to-slate-100 lg:overflow-hidden lg:rounded-[20px] lg:border lg:border-slate-300">
      <div className="absolute inset-y-0 right-0 left-[22%] -z-10 hidden lg:landscape:block">
        <LoginArtwork />
        <div className="pointer-events-none absolute inset-y-0 left-0 w-[45%] bg-linear-to-r from-slate-100 via-slate-100/60 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-linear-to-t from-slate-100/70 to-transparent" />
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 lg:landscape:w-[46%] lg:landscape:max-w-[880px]">
        <LoginForm />
        <p className="mt-4 text-center text-sm text-slate-600">
          Belum punya akun? Hubungi admin E-Sniffer.
        </p>
        <p className="mt-4 text-center text-[13px] text-slate-600">
          © 2026 · E-Sniffer
        </p>
      </div>
    </div>
  );
}
