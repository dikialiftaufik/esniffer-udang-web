import { LoginArtwork } from "../components/LoginArtwork";
import { LoginForm } from "../components/LoginForm";

/**
 * Mobile-first: satu kolom yang boleh memanjang dan digulir. Bingkai muncul di
 * `lg`, kolom ilustrasi hanya di desktop landscape. Lebar kolom itu dibatasi
 * oleh tinggi layar agar kepala dan tablet di gambar tidak terpotong.
 */
export default function LoginPage() {
  return (
    <div className="flex flex-1 flex-col bg-slate-100 bg-linear-to-br from-teal-100/60 via-slate-100 via-40% to-slate-100 lg:overflow-hidden lg:rounded-[20px] lg:border lg:border-slate-300 lg:landscape:grid lg:landscape:grid-cols-[minmax(0,1fr)_min(54.5%,calc((100dvh-2rem)*0.985))]">
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6">
        <LoginForm />
        <p className="mt-4 text-center text-sm text-slate-600">
          Belum punya akun? Hubungi admin E-Sniffer.
        </p>
        <p className="mt-4 text-center text-[13px] text-slate-600">
          © 2026 · E-Sniffer
        </p>
      </div>

      <div className="relative hidden lg:landscape:block">
        <LoginArtwork />
        <div className="pointer-events-none absolute inset-y-0 left-0 w-32 bg-linear-to-r from-slate-100 to-transparent" />
      </div>
    </div>
  );
}
