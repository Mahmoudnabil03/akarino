# Testing guide

## Fast validation

```bash
npm run typecheck
npm run lint
npm test
```

Vitest runs unit and integration suites. The `server-only` package is aliased to an empty test shim; no browser or production secrets are used. Integration tests use an isolated JSON file under `data/`.

## Browser workflows

```bash
npx playwright install chromium
npm run test:e2e
```

Playwright resets demo data, creates a production Next.js build, starts it on `127.0.0.1:3100`, runs serially in Chromium, captures screenshots/traces on failure, stops the server, and restores demo data.

Covered journeys:

1. Login and Arabic supervised dashboard.
2. Simulator message → Arabic draft → edit/send → proposed knowledge lesson.
3. New incoming message → old pending draft becomes stale.
4. Human takeover → AI stops → manual reply still sends.
5. CSV upload → detected columns → row preview → confirmed inventory commit.
6. Conflicting appointment for the same agent is rejected.
7. TikTok and disconnected Google states are explicit and actionable.
8. Mobile conversation and context drawers remain accessible.

## External-service tests to run after credentials are supplied

- Meta webhook with valid, invalid, modified-body, and duplicate signatures/events.
- Real Messenger and Instagram test-user DMs and comments, including expired reply windows.
- Google token refresh/revocation, free/busy conflict, event create/update/cancel, and duplicate retry.
- YouTube poll quota, duplicate comments, public replies, and private-inquiry handoff.
- TikTok only for capabilities explicitly granted to the app/account/region.
- Two concurrent booking attempts against managed Postgres; exactly one should succeed.
- Two-organization RLS tests proving that browser clients cannot read other organizations or credential/raw-event tables.

## Accessibility and visual checks

Test at desktop, tablet, and 390px mobile widths; keyboard through navigation, conversation selection, dialogs, draft editing, approval, and takeover. Verify Arabic shaping, mixed-direction phone/listing IDs/prices, visible focus, reduced motion, long listing titles, and external-image failures. The UI uses text/icons in addition to status color.
