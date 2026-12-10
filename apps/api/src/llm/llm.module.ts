import { Module } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { SecretBox } from "../common/secret-box"
import { LlmAdminService } from "./llm-admin.service"
import { LlmGateway } from "./llm-gateway"
import { LlmUsageService } from "./llm-usage.service"
import { LlmRepository } from "./llm.repository"
import { AI_SECRET_BOX, CHAT_ADAPTER } from "./llm.types"
import { OpenAiCompatibleAdapter } from "./openai-compatible.adapter"
import { PlatformAiController } from "./platform-ai.controller"

@Module({
  controllers: [PlatformAiController],
  providers: [
    LlmRepository,
    LlmGateway,
    LlmAdminService,
    LlmUsageService,
    { provide: CHAT_ADAPTER, useClass: OpenAiCompatibleAdapter },
    {
      provide: AI_SECRET_BOX,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>("AI_KEYS_ENCRYPTION_KEY")
        return secret ? new SecretBox(secret) : null
      },
    },
  ],
  exports: [LlmGateway],
})
export class LlmModule {}
