import {
  extractBearerToken,
  InvalidTokenError,
  type AuthUser,
  type TokenVerifier,
} from '@kbuddy/auth';
import {
  CORRELATION_HEADER,
  ERROR_CODES,
  resolveCorrelationId,
  toErrorResponse,
  type ErrorCode,
} from '@kbuddy/utilities';
import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { rateLimit } from 'express-rate-limit';
import { createProxyMiddleware } from 'http-proxy-middleware';

export interface GatewayRoute {
  /** Path prefix after `/api`, e.g. `/v1/users`. */
  prefix: string;
  target: string;
}

export interface GatewayOptions {
  routes: GatewayRoute[];
  /** Unauthenticated prefixes, e.g. public booking pages. Rate-limited per client address. */
  publicRoutes?: GatewayRoute[];
  verifier: TokenVerifier;
  rateLimitPerMinute: number;
  authFailureLimitPerMinute: number;
  upstreamTimeoutMs: number;
  onUpstreamError?: (error: Error, target: string, correlationId: string) => void;
}

type GatewayRequest = Request & {
  id?: unknown;
  user?: AuthUser;
  upstream?: RequestHandler;
  isPublic?: boolean;
};

const correlationIdOf = (req: GatewayRequest) =>
  typeof req.id === 'string' ? req.id : resolveCorrelationId(req.headers[CORRELATION_HEADER]);

function fail(
  req: GatewayRequest,
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
) {
  if (res.headersSent) return;
  res.status(status).json(toErrorResponse(code, message, { correlationId: correlationIdOf(req) }));
}

/**
 * Everything under `/api`: throttle repeated authentication failures per client address, resolve
 * the upstream, verify the access token, throttle per user, then stream the request through.
 * The Authorization header is forwarded untouched; services verify it again themselves.
 */
export function createGatewayRouter(options: GatewayOptions): Router {
  const proxy = (target: string) =>
    createProxyMiddleware<GatewayRequest, Response>({
      target,
      changeOrigin: true,
      xfwd: true,
      proxyTimeout: options.upstreamTimeoutMs,
      timeout: options.upstreamTimeoutMs,
      on: {
        error: (error, req, res) => {
          options.onUpstreamError?.(error, target, correlationIdOf(req));
          if ('status' in res) {
            fail(
              req,
              res,
              502,
              ERROR_CODES.UPSTREAM_UNAVAILABLE,
              'The service is temporarily unavailable',
            );
          }
        },
      },
    }) as unknown as RequestHandler;

  const upstreams = options.routes.map(({ prefix, target }) => ({
    prefix,
    handler: proxy(target),
    isPublic: false,
  }));
  const publicUpstreams = (options.publicRoutes ?? []).map(({ prefix, target }) => ({
    prefix,
    handler: proxy(target),
    isPublic: true,
  }));
  // Public prefixes are more specific and must win over any overlapping authenticated prefix.
  const allUpstreams = [...publicUpstreams, ...upstreams];

  const limited = (req: Request, res: Response) =>
    fail(req, res, 429, ERROR_CODES.RATE_LIMITED, 'Too many requests; try again shortly');

  const authFailureLimiter = rateLimit({
    windowMs: 60_000,
    limit: options.authFailureLimitPerMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (_req, res) => res.statusCode !== 401,
    handler: limited,
  });

  const userLimiter = rateLimit({
    windowMs: 60_000,
    limit: options.rateLimitPerMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => (req as GatewayRequest).user!.id,
    handler: limited,
  });

  const ipLimiter = rateLimit({
    windowMs: 60_000,
    limit: options.rateLimitPerMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: limited,
  });

  const resolveUpstream = (req: GatewayRequest, res: Response, next: NextFunction) => {
    const path = req.path;
    const match = allUpstreams.find((u) => path === u.prefix || path.startsWith(`${u.prefix}/`));
    if (!match) return fail(req, res, 404, ERROR_CODES.NOT_FOUND, 'Route not found');
    req.upstream = match.handler;
    req.isPublic = match.isPublic;
    next();
  };

  const authenticate = async (req: GatewayRequest, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) return fail(req, res, 401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required');
    try {
      req.user = await options.verifier.verify(token);
    } catch (error) {
      if (error instanceof InvalidTokenError) {
        return fail(req, res, 401, ERROR_CODES.UNAUTHENTICATED, error.message);
      }
      return next(error);
    }
    next();
  };

  const forward = (req: GatewayRequest, res: Response, next: NextFunction) => {
    req.headers[CORRELATION_HEADER] = correlationIdOf(req);
    req.upstream!(req, res, next);
  };

  const authenticateUnlessPublic = (req: GatewayRequest, res: Response, next: NextFunction) =>
    req.isPublic ? next() : void authenticate(req, res, next);

  const throttleUnlessPublic = (req: GatewayRequest, res: Response, next: NextFunction) =>
    req.isPublic ? ipLimiter(req, res, next) : userLimiter(req, res, next);

  const router = Router();
  router.use(
    authFailureLimiter,
    resolveUpstream,
    authenticateUnlessPublic,
    throttleUnlessPublic,
    forward,
  );
  return router;
}
