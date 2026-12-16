import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottleGuard } from "../../common/throttle.guard.js";
import { EMAIL_PROVIDER } from "../../common/tokens.js";
import { env } from "../../config/env.js";
import { AccountDeletionService } from "./account-deletion.service.js";
import { AuthController } from "./auth.controller.js";
import { AuthGuard } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";
import { ConsoleEmailProvider, SmtpEmailProvider } from "./email.provider.js";
import { InvitesService } from "./invites.service.js";
import { TokensService } from "./tokens.service.js";

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    AccountDeletionService,
    TokensService,
    InvitesService,
    { provide: EMAIL_PROVIDER, useFactory: () => (env().EMAIL_PROVIDER === "smtp" ? new SmtpEmailProvider(env()) : new ConsoleEmailProvider()) },
    // every route requires a signed-in user unless marked @Public()
    { provide: APP_GUARD, useClass: AuthGuard },
    // registered after AuthGuard so it runs after it: a @Throttle route can then
    // count against the signed-in account rather than a shared address
    { provide: APP_GUARD, useClass: ThrottleGuard },
  ],
  exports: [AuthService, TokensService, InvitesService, EMAIL_PROVIDER],
})
export class AuthModule {}
