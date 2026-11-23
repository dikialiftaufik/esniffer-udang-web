import type { UserRole } from "@prisma/client";
import { requireAuth, verifyCsrfAndOrigin } from "../auth/guard.ts";
import type { SessionWithUser } from "../auth/session.ts";
import { errorResponse, getRequestId } from "./response.ts";

/**
 * Adapter route handler.
 *
 * Satu tempat untuk empat urusan yang dulu disalin di setiap `route.ts`:
 * request-id, verifikasi Origin/CSRF, autentikasi + peran, dan pemetaan error
 * menjadi respons JSON. Service fitur tidak perlu tahu soal hal-hal itu.
 */
export interface RouteOptions {
  /** Peran yang boleh mengakses. Default `["VIEWER", "ADMIN"]`. */
  roles?: UserRole[];
  /** Verifikasi Origin/Referer + token CSRF untuk request yang mengubah state. */
  csrf?: boolean;
  /** Route publik: tidak memerlukan sesi (mis. login). */
  public?: boolean;
}

/** Bentuk `context` yang diberikan Next.js pada route dinamis. */
export interface RouteContext<P extends Record<string, string>> {
  params: Promise<P>;
}

interface RouteEnv<P extends Record<string, string>> {
  request: Request;
  requestId: string;
  context: RouteContext<P>;
  params: P;
}

/**
 * Kontrak yang diterima service fitur dari route.
 *
 * Menyertakan `auth` sekali di sini membuat service tidak perlu memanggil
 * `requireAuth` sendiri, sementara body lama tetap bisa memakai nama
 * `request`, `context`, `auth`, dan `requestId` lewat destructuring.
 */
export interface ServiceEnv<
  P extends Record<string, string> = Record<string, never>,
> extends RouteEnv<P> {
  auth: SessionWithUser;
}

/** Varian untuk route publik: tidak ada sesi, `auth` selalu null. */
export interface PublicServiceEnv<
  P extends Record<string, string> = Record<string, never>,
> extends RouteEnv<P> {
  auth: null;
}

export interface PublicRouteInput<P extends Record<string, string>>
  extends RouteEnv<P> {
  auth: null;
}

export interface AuthenticatedRouteInput<P extends Record<string, string>>
  extends RouteEnv<P> {
  auth: SessionWithUser;
}

/**
 * Signature route yang diharapkan Next.js.
 *
 * Parameter kedua pada signature pertama **wajib**: validator tipe yang
 * di-generate Next (`.next/types/**`, dipakai `next build --webpack` dan
 * typecheck CI) menolak `context` opsional karena tidak memenuhi
 * `ParamCheck<RouteContext>`. Signature kedua menjaga test integrasi tetap
 * dapat memanggil handler langsung seperti `GET(request)`; saat runtime Next
 * selalu mengirim objek context, dan adapter tetap aman bila `params` tidak ada.
 */
export type RouteHandler<
  P extends Record<string, string> = Record<string, never>,
> = {
  (request: Request, context: RouteContext<P>): Promise<Response>;
  (request: Request): Promise<Response>;
};

async function runRoute<
  P extends Record<string, string>,
  A extends SessionWithUser | null,
>(
  options: RouteOptions,
  handler: (input: RouteEnv<P> & { auth: A }) => Promise<Response>,
  request: Request,
  context?: RouteContext<P>,
): Promise<Response> {
  const requestId = getRequestId(request);
  try {
    if (options.csrf) verifyCsrfAndOrigin(request);
    const auth = (options.public
      ? null
      : await requireAuth(request, options.roles ?? ["VIEWER", "ADMIN"])) as A;
    const params = (context ? await context.params : {}) as P;
    const resolvedContext = context ?? { params: Promise.resolve(params) };
    return await handler({
      request,
      requestId,
      context: resolvedContext,
      params,
      auth,
    });
  } catch (error) {
    return errorResponse(error, requestId, request);
  }
}

/** Route publik: tanpa sesi, tetap mendapat request-id dan pemetaan error. */
export function publicRoute<P extends Record<string, string> = Record<string, never>>(
  handler: (input: PublicRouteInput<P>) => Promise<Response>,
): RouteHandler<P> {
  return (request: Request, context?: RouteContext<P>) =>
    runRoute({ public: true }, handler, request, context);
}

/** Route terautentikasi: peran + CSRF dideklarasikan di route, bukan di service. */
export function withRoute<P extends Record<string, string> = Record<string, never>>(
  options: RouteOptions,
  handler: (input: AuthenticatedRouteInput<P>) => Promise<Response>,
): RouteHandler<P> {
  return (request: Request, context?: RouteContext<P>) =>
    runRoute(options, handler, request, context);
}

/** Route publik yang juga memverifikasi Origin/CSRF (mis. login/logout). */
export function publicRouteWithCsrf<
  P extends Record<string, string> = Record<string, never>,
>(
  handler: (input: PublicRouteInput<P>) => Promise<Response>,
): RouteHandler<P> {
  return (request: Request, context?: RouteContext<P>) =>
    runRoute({ public: true, csrf: true }, handler, request, context);
}
