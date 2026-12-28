import type { AuthResponse, CsrfResponse } from "@gembala/shared"
import { localizeIssue, localizeMessage, type ApiIssue } from "./api-errors"

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api"
let accessToken: string | null = null
let csrfToken: string | null = null
let refreshPromise: Promise<AuthResponse | null> | null = null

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

const postRefresh = () => fetch(`${API_URL}/auth/refresh`, { method: "POST", credentials: "include", headers: { "X-CSRF-Token": csrfToken ?? "", "Cache-Control": "no-store" } })

async function rotateSession(): Promise<AuthResponse | null> {
  const cached = csrfToken !== null
  if (!cached && !(await bootstrapCsrf())) return null
  let res = await postRefresh()
  // A session has one CSRF token at a time, so opening another tab invalidates the one cached here.
  if (res.status === 401 && cached && (await bootstrapCsrf())) res = await postRefresh()
  if (!res.ok) {
    if (res.status === 401) clearToken() // the session is over; a 429 or 5xx is not a sign-out
    return null
  }
  const auth = await parse<AuthResponse>(res)
  accessToken = auth.accessToken
  return auth
}

// Two refreshes with one cookie look like a replayed token to the API, which revokes the session.
// The promise covers this tab (React's dev double-mount did exactly that); the lock covers other tabs.
export function restoreSession(): Promise<AuthResponse | null> {
  refreshPromise ??= (async () => (navigator.locks ? await navigator.locks.request("gembala-refresh", rotateSession) : await rotateSession()))()
    .finally(() => { refreshPromise = null })
  return refreshPromise
}

export async function apiFetch<T>(path: string, opts: FetchOptions = {}): Promise<T> {
  const request = () => fetch(`${API_URL}${path}`, { method: opts.method ?? "GET", credentials: "include", headers: { ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) }, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined })
  let res = await request()
  if (res.status === 401 && !opts.skipRefresh && !path.startsWith("/auth/")) {
    if (await restoreSession()) res = await request()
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
