import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) {
  (globalThis as any).crypto = webcrypto;
}

import { ForbiddenException, ValidationPipe, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import compression from 'compression';
import mongoSanitize from 'express-mongo-sanitize';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { MongoErrorFilter } from './common/filters/mongo-error.filter';
import { BlankOptionalPipe } from './common/pipes/blank-optional.pipe';
import { initErrorReporting } from './common/observability/error-reporter';
import { tenantResolver } from './common/middleware/tenant.middleware';

const PLACEHOLDER_SECRETS = new Set(['', 'change-me-in-production', 'changeme', 'secret']);

/** Refuse to boot in production with placeholder secrets — a silent weak
 *  JWT secret means anyone can mint valid tokens for any organisation. */
function assertProductionSecrets(logger: Logger) {
  if (process.env.NODE_ENV !== 'production') return;
  for (const key of ['JWT_SECRET', 'ENCRYPTION_KEY']) {
    const value = (process.env[key] ?? '').trim();
    if (PLACEHOLDER_SECRETS.has(value.toLowerCase()) || value.length < 16) {
      logger.error(`${key} is unset or a placeholder. Generate one with: openssl rand -hex 32`);
      throw new Error(`Refusing to start in production with a weak ${key}`);
    }
  }
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  assertProductionSecrets(logger);
  initErrorReporting();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true, bodyParser: false });
  // Keep webhook raw-body support while allowing practical vector layer
  // uploads. The geography service applies a stricter 5 MB GeoJSON limit.
  (app.useBodyParser as any)('json', true, { limit: '6mb' });
  (app.useBodyParser as any)('urlencoded', true, { extended: true, limit: '1mb' });
  app.setGlobalPrefix('api');

  // Behind nginx / a platform load balancer every request arrives from the
  // proxy's address, so without this the rate limiter counts all users as one
  // client. Trust exactly the configured number of hops (default: one in
  // production, none locally) — trusting more would let a caller spoof
  // X-Forwarded-For and dodge the limiter.
  const configuredTrustProxy = process.env.TRUST_PROXY?.trim();
  const trustProxy = configuredTrustProxy || (process.env.NODE_ENV === 'production' ? '1' : '0');
  app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);

  // Let Mongo connections and in-flight requests finish on SIGTERM (deploys).
  app.enableShutdownHooks();

  // ── Security ──────────────────────────────────────────────────────────────
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc:  ["'self'"],
        scriptSrc:   ["'self'"],
        styleSrc:    ["'self'", "'unsafe-inline'"],
        imgSrc:      ["'self'", 'data:', 'https:'],
        connectSrc:  ["'self'", 'https://api.anthropic.com', 'https://api.stripe.com'],
        frameSrc:    ["'none'"],
        objectSrc:   ["'none'"],
      },
    },
    hsts: { maxAge: 31_536_000, includeSubDomains: true, preload: true },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));

  // ── Compression (C3) ──────────────────────────────────────────────────────
  app.use(compression());

  // ── Disable browser caching for all API responses ─────────────────────────
  app.use((_req: any, res: any, next: any) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // ── MongoDB injection sanitisation (H5) ───────────────────────────────────
  app.use((req: any, res: any, next: any) => {
    ['body', 'params', 'headers'].forEach((k) => {
      if (req[k]) {
        req[k] = mongoSanitize.sanitize(req[k]);
      }
    });
    if (req.query) {
      for (const key in req.query) {
        if (Object.prototype.hasOwnProperty.call(req.query, key)) {
          req.query[key] = mongoSanitize.sanitize(req.query[key]);
        }
      }
    }
    next();
  });

  // ── Validation ────────────────────────────────────────────────────────────
  // BlankOptionalPipe runs first: a blank optional date/dropdown/id from a form
  // means "not provided" and must not reach validation as a value.
  app.useGlobalPipes(
    new BlankOptionalPipe(),
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  // Filters are applied last-registered-first, so the catch-all is listed first
  // and the more specific MongoErrorFilter still wins for Mongo errors.
  // Malformed ObjectIds → 400 instead of unhandled 500s
  app.useGlobalFilters(new AllExceptionsFilter(), new MongoErrorFilter());

  // ── Tenant resolver ───────────────────────────────────────────────────────
  app.use(tenantResolver as any);

  // ── CORS ──────────────────────────────────────────────────────────────────
  const extraOrigins = (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const allowedOrigins = [
    'http://localhost:4200',
    'http://127.0.0.1:4200',
    ...extraOrigins,
  ];
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      // A disallowed origin is the caller's problem, not a server fault. A bare
      // Error surfaces as a 500, which both misleads the client and fills error
      // tracking with entries that are not defects.
      logger.warn(`Blocked CORS request from origin: ${origin}`);
      return callback(new ForbiddenException('CORS origin not allowed'));
    },
    credentials: true,
  });

  // ── Swagger (disable in production for security/perf) ────────────────────
  if (process.env.NODE_ENV !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Evidara ME API')
      .setDescription('API documentation for the Evidara M&E backend')
      .setVersion('1.0')
      .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'JWT')
      .build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));
  }

  const port = process.env.PORT ?? 3000;
  await app.listen(port, '0.0.0.0');
  logger.log(`API running on port ${port} [${process.env.NODE_ENV ?? 'development'}]`);
}
bootstrap();
