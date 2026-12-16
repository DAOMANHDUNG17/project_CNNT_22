import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

export interface RequestContext { ip?: string; userAgent?: string; method?: string; path?: string }

/** Per-request metadata (IP, user agent) so audit entries can be written from any service without plumbing. */
export const requestContext = new AsyncLocalStorage<RequestContext>();

export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction) {
  const userAgent = req.headers['user-agent'];
  requestContext.run({
    // req.ip honours Express "trust proxy"; X-Forwarded-For is never read directly because clients can forge it.
    ip: req.ip?.slice(0, 64),
    userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 300) : undefined,
    method: req.method,
    path: req.originalUrl?.split('?')[0]?.slice(0, 200),
  }, next);
}
