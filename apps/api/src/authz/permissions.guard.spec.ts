import { ForbiddenException } from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { PermissionsGuard } from "./permissions.guard"
import { PLATFORM_ADMIN_KEY } from "./decorators"

function ctx(auth: object) {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ auth }) }),
  } as any
}

describe("PermissionsGuard platform admin", () => {
  const reflector = { getAllAndOverride: jest.fn((key: string) => (key === PLATFORM_ADMIN_KEY ? true : undefined)) } as unknown as Reflector
  const guard = new PermissionsGuard(reflector)

  it("rejects a system admin who is not a platform admin", () => {
    expect(() => guard.canActivate(ctx({ isSystemAdmin: true, isPlatformAdmin: false }))).toThrow(
      new ForbiddenException("platform admin access required"),
    )
  })

  it("allows a platform admin", () => {
    expect(guard.canActivate(ctx({ isSystemAdmin: true, isPlatformAdmin: true }))).toBe(true)
  })
})
