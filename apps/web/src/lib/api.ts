import type { AuthResponse, CsrfResponse } from "@gembala/shared"
import { localizeIssue, localizeMessage, type ApiIssue } from "./api-errors"

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api"
let accessToken: string | null = null
let csrfToken: string | null = null

// Before cookie sessions (1805f42) the access token lived in localStorage; drop any leftover copy.
try { localStorage.removeItem("gembala.token") } catch { /* storage unavailable */ }

export function getToken(): string | null { return accessToken }
export function setToken(token: string | null) { accessToken = token }
export function clearToken() { accessToken = null; csrfToken = null }

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) { super(message); this.name = "ApiError"; this.status = status }
}

type FetchOptions = { method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; body?: unknown; skipRefresh?: boolean }

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = res.statusText
    try {
      const data = await res.json()
      message = typeof data.message === "string" ? localizeMessage(data.message) : Array.isArray(data.message) ? data.message.map(localizeMessage).join(", ") : message
      // nestjs-zod: { message: "Validation failed", errors: [{ code, message, path, ... }] } — the issues are the useful part
      if (Array.isArray(data.errors)) {
        const issues = [...new Set((data.errors as ApiIssue[]).filter((e) => e && typeof e === "object").map(localizeIssue))]
        if (issues.length) message = issues.join(" · ")
      }
    } catch { /* non-JSON */ }
    throw new ApiError(res.status, message)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

async function bootstrapCsrf(): Promise<boolean> {
  const res = await fetch(`${API_URL}/auth/csrf`, { credentials: "include", headers: { "Cache-Control": "no-store" } })
  if (!res.ok) return false
  csrfToken = (await parse<CsrfResponse>(res)).csrfToken
  return true
}

async function postRefresh(): Promise<Response | null> {
  if (!csrfToken && !(await bootstrapCsrf())) return null
  return fetch(`${API_URL}/auth/refresh`, { method: "POST", credentials: "include", headers: { "X-CSRF-Token": csrfToken ?? "", "Cache-Control": "no-store" } })
}

// Tabs share one refresh cookie: two refreshes sent with it look like a replayed token to
// the API, which revokes the session. So refreshes are single-flight within a tab and
// serialized across tabs (a waiting tab then sends the cookie the previous one rotated).
function withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  // request() resolves with the callback's result, already awaited
  return "locks" in navigator ? navigator.locks.request("gembala-auth-refresh", fn) as Promise<T> : fn()
}

let refreshPromise: Promise<AuthResponse | null> | null = null
function refreshSession(): Promise<AuthResponse | null> {
  refreshPromise ??= withRefreshLock(async () => {
    // Each /auth/csrf call replaces the session's CSRF token, so another tab may have
    // superseded ours: fetch a fresh one and retry once before giving up.
    const hadCsrf = csrfToken !== null
    let res = await postRefresh()
    if (res?.status === 401 && hadCsrf) { csrfToken = null; res = await postRefresh() }
    if (!res?.ok) { clearToken(); return null }
    const auth = await parse<AuthResponse>(res); accessToken = auth.accessToken; return auth
  }).finally(() => { refreshPromise = null })
  return refreshPromise
}

export function restoreSession(): Promise<AuthResponse | null> { return refreshSession() }

export async function apiFetch<T>(path: string, opts: FetchOptions = {}): Promise<T> {
  const request = () => fetch(`${API_URL}${path}`, { method: opts.method ?? "GET", credentials: "include", headers: { ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) }, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined })
  let res = await request()
  if (res.status === 401 && !opts.skipRefresh && !path.startsWith("/auth/")) {
    if (await refreshSession()) res = await request()
  }
  return parse<T>(res)
}

export async function authenticate(path: "/auth/login" | "/auth/register" | "/auth/accept-invite", body: unknown): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}${path}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(body) })
  const auth = await parse<AuthResponse>(res); accessToken = auth.accessToken; await bootstrapCsrf(); return auth
}

export async function logoutRequest(all = false): Promise<void> {
  try {
    await apiFetch<void>(all ? "/auth/logout-all" : "/auth/logout", { method: "POST" })
  } finally {
    clearToken()
  }
}
