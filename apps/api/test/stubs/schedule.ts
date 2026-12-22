import { Module } from "@nestjs/common"

// @nestjs/schedule is ESM-only and cannot be loaded by the CJS Jest setup.
// Crons must not fire during tests anyway, so e2e runs map it to this no-op.
@Module({})
export class ScheduleModule {
  static forRoot() {
    return { module: ScheduleModule }
  }
}

export const Cron = (): MethodDecorator => () => undefined
