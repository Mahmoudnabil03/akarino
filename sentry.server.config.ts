import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.SENTRY_DSN || undefined,
  tracesSampleRate: 0.1,
  beforeSend(event) {
    if (event.request) { delete event.request.cookies; delete event.request.headers; delete event.request.data; }
    return event;
  },
});
