import {
  createParamDecorator,
  Inject,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { extractBearerToken, type AuthUser, type TokenVerifier } from '@kbuddy/auth';
import { AppError } from '@kbuddy/utilities';
import type { Request } from 'express';

export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');
const IS_PUBLIC = 'kbuddy:isPublic';

export interface ServiceRequest extends Request {
  id: string;
  user?: AuthUser;
}

/** Opts a controller or route out of the global access token check. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const user = context.switchToHttp().getRequest<ServiceRequest>().user;
  if (!user) throw AppError.unauthorized();
  return user;
});

export const CorrelationId = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<ServiceRequest>().id,
);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TOKEN_VERIFIER) private readonly verifier: TokenVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<ServiceRequest>();
    const token = extractBearerToken(request.headers.authorization);
    if (!token) throw AppError.unauthorized();
    request.user = await this.verifier.verify(token);
    return true;
  }
}
