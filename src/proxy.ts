import { NextResponse } from "next/server.js";
import { getAuthenticatedUser } from "./server/auth/guard.ts";

/**
 * Penjaga `/uploads/**`. Berkas yang sudah ada di `public/uploads` saat server
 * start dilayani statis tanpa melewati route handler; proxy berjalan lebih dulu,
 * jadi jalur itu ikut tertutup.
 */
export async function proxy(request: Request): Promise<Response> {
  let pathname: string;
  try {
    // Penyaji berkas statis membaca path yang sudah di-decode.
    pathname = decodeURIComponent(new URL(request.url).pathname);
  } catch {
    return new Response("Bad Request", { status: 400 });
  }

  // Foto draf hanya boleh dibaca pemiliknya lewat API draf.
  if (pathname.split(/[\\/]/).some((part) => part.toLowerCase() === "drafts")) {
    return new Response("Not Found", { status: 404 });
  }

  if (!(await getAuthenticatedUser(request))) {
    return new Response("Unauthorized", { status: 401 });
  }

  // Berkas statis bawaannya `public`; foto hanya boleh di-cache browser sendiri.
  return NextResponse.next({
    headers: { "Cache-Control": "private, max-age=86400" },
  });
}

export const config = { matcher: "/uploads/:path*" };
