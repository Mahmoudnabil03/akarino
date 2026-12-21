# AI automation progress

## Model

The Wrangler configuration now declares the `AI` binding and sets `AI_MODEL` to `@cf/google/gemma-4-26b-a4b-it`. Cloudflare lists the model at $0.10 per million input tokens and $0.30 per million output tokens. Google describes multilingual support for Gemma 4. Egyptian Arabic and Franco-Arabic quality have not been verified on the live binding. The model is a low-cost candidate, and the cheapest model meeting the dialect requirement has not been established.

Workers AI JSON mode is not documented for this model in Cloudflare's supported-model list. The wrapper requests schema output first, retries with the schema in the prompt, validates locally, and returns no result on failure. Existing reply and label generation retain their local fallbacks.

## Phase status

1. The Leads page groups existing records by stage and shows last activity and the next confirmed appointment. The requested server-side role enforcement and isolation tests remain incomplete.
2. Structured message analysis and stage decision helpers are available. Background processing, persisted proposals, action history and automatic stage changes are not connected.
3. Cairo date conversion and appointment decisions are available. Calendar booking, conflict detection, rescheduling, cancellation and notifications are not connected.
4. Launch excerpt extraction can associate values with matching source quotes. PDF upload, conversion, storage, review and publication are not connected.
5. The existing AI Studio knowledge list now searches normalized Arabic and English text. Launch browsing, structured filters, expiry handling and cited answers remain incomplete.

## Stage transitions

| Current | Allowed next |
| --- | --- |
| New | Qualifying |
| Qualifying | Qualified |
| Qualified | Viewing |
| Viewing | Qualified, Won, Lost |
| Won | Manual review |
| Lost | Manual review |

Won and Lost always require human review. The data model has no reservation-paid stage. The decision helper requires matching evidence and at least 0.85 confidence for an automatic recommendation, and ignores messages older than a recorded manual change. It does not write changes.

## Local checks

Run `npm test`, `npm run typecheck` and `npm run lint` from the repository root. The unit tests use a simulated model. Live inference, PDF conversion and end-to-end booking have not been tested. No deployment was performed.
