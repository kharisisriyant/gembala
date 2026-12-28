import { beforeEach, describe, expect, it, vi } from "vitest"

const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })

// A tiny stand-in for the API: one session whose CSRF token is replaced whenever a tab asks for one.
function fakeServer() {
  const state = { csrf: "", issued: 0, valid: "", refreshStatus: 0, signedOut: false }
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    if (url.endsWith("/auth/csrf")) {
      if (state.signedOut) return json(401)
      state.csrf = `csrf-${++state.issued}`
      return json(200, { csrfToken: state.csrf })
    }
    if (url.endsWith("/auth/refresh")) {
      if (state.refreshStatus) return json(state.refreshStatus)
      if (state.signedOut || headers.get("X-CSRF-Token") !== state.csrf) return json(401)
      state.valid = `access-${++state.issued}`
      return json(200, { accessToken: state.valid, me: {} })
    }
    return headers.get("Authorization") === `Bearer ${state.valid}` ? json(200, { ok: true }) : json(401)
  })
  const refreshes = () => fetch.mock.calls.filter(([url]) => url.endsWith("/auth/refresh")).length
  return { state, fetch, refreshes }
}

describe("session refresh", () => {
  let server: ReturnType<typeof fakeServer>
  let api: typeof import("./api")

  beforeEach(async () => {
    vi.resetModules()
    server = fakeServer()
    vi.stubGlobal("fetch", server.fetch)
    vi.stubGlobal("navigator", {})
    api = await import("./api")
    await api.restoreSession()
  })

  it("survives another tab replacing the CSRF token", async () => {
    server.state.csrf = "taken-by-another-tab"
    server.state.valid = "expired"
    await expect(api.apiFetch("/members")).resolves.toEqual({ ok: true })
    expect(api.getToken()).toBe(server.state.valid)
  })

  it("refreshes once for requests that fail together", async () => {
    const before = server.refreshes()
    server.state.valid = "expired"
    await Promise.all([api.apiFetch("/members"), api.apiFetch("/groups"), api.apiFetch("/tags")])
    expect(server.refreshes()).toBe(before + 1)
  })

  it("clears the token when the session is over", async () => {
    server.state.signedOut = true
    server.state.valid = "expired"
    await expect(api.apiFetch("/members")).rejects.toMatchObject({ status: 401 })
    expect(api.getToken()).toBeNull()
  })

  it("does not sign out on a rate limit or server error", async () => {
    const token = api.getToken()
    server.state.refreshStatus = 429
    server.state.valid = "expired"
    await expect(api.apiFetch("/members")).rejects.toMatchObject({ status: 401 })
    expect(api.getToken()).toBe(token)
  })
})
