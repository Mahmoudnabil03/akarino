# Owner inputs required for production

No input is required to use the local simulator. Provide the following only when you are ready to activate managed services and real customer channels.

## Business and brand
- Final product/company name, logo (SVG preferred), and optional English name.
- Organization phone, public sales email, city/country, and default timezone (default: `Africa/Cairo`).
- Weekly working days and opening/closing hours.
- Egyptian Arabic sales playbook, greeting style, forbidden claims, escalation rules, and human handoff expectations.
- Approved FAQs, business policies, viewing rules, privacy/retention requirements, and the administrator's email.
- Team members' names, emails, roles, assignments, and whether calendars are shared or individual.

## Real inventory
- XLSX/CSV export of every rent and sale apartment using the downloadable template.
- Exact listing ID, type, title, status, current price/currency, city/neighborhood, rooms/baths/area, furnishing, amenities, parking, and media URLs.
- Rentals: payment frequency, deposit, minimum lease, included utilities/maintenance.
- Sales: down payment, installment availability/duration, delivery date, and approved payment-plan notes.
- Address visibility rules and public listing URLs where available.
- Which staff members may change availability and pricing.

## Firebase Auth / deployment
- Firebase project with the Email/Password provider enabled.
- Firebase web client config: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (set as build variables, then redeploy).
- Each team member's Firebase Auth user created with the same email used in Akarino's team settings.
- Cloudflare Workers Builds or deployment access for the main Worker and `akarino-production-jobs`.
- Final custom domain, if the Workers.dev URL is not used.
- Sentry DSN and optional auth token.
- A secure secret-generation/management process; do not send production secrets in chat. Enter them directly into the deployment secret manager.
- Optional: Supabase `DATABASE_URL`/anon key only if the alternative Postgres/Realtime path is selected; not required for Firebase Auth or Cloudflare D1.

## AI provider
- Preferred model/provider and server-only API key, or approval to use the included deterministic Arabic engine for the pilot.
- Monthly usage limits and alert thresholds.

## Meta
- Meta developer app ID and secret entered into server secrets.
- Webhook verify token.
- Confirmation of the Facebook Page and linked Instagram professional account to connect.
- Required products/permissions and app-review status.
- Authorized test users for Messenger and Instagram end-to-end tests.
- Confirmation that any previously hard-coded token has been revoked and rotated.

## Google / YouTube
- Google Cloud OAuth Web client ID and secret entered into server secrets.
- Approved OAuth redirect URI and consent-screen configuration.
- Google Calendar IDs or confirmation that each agent should use `primary`.
- YouTube channel to poll and an authorized account for comments/replies.
- Private-inquiry destination (Messenger or secure contact workflow).

## TikTok
- Official developer app credentials and exact granted products/scopes, only after approval.
- Account/region capability confirmation and webhook configuration.
- Do not provide account passwords and do not request unofficial automation.

## Pilot approval
- Who approves replies, listings, appointments, knowledge lessons, and agent-version activation.
- Target evaluation threshold and supervised pilot duration.
- Notification recipients for failed sends, integration expiry, booking conflicts, and daily summaries.
- Go/no-go approval only after real-account tests pass. Automatic sending remains off unless separately approved and evaluated.
