# Meta CRM conversion events

## Implementation

Akarino uses the server-side Meta Conversions API for CRM outcomes. It does not install a browser Pixel on the staff dashboard. Staff page views, internal notes, draft replies, assignments and reminders do not represent customer conversions.

The existing outbox in `server/meta/capi-outbox.ts` records events with the CRM transaction. The dispatcher sends them after commit and the jobs Worker retries transient failures every ten minutes. Records are deduplicated by lead/stage or appointment/milestone. Events require a usable Meta lead ID, email or phone. Simulator leads are excluded.

## Event map

| CRM occurrence | Meta `event_name` |
| --- | --- |
| New lead | `Lead` |
| Qualifying | `QualifyingLead` |
| Qualified | `QualifiedLead` |
| Viewing stage | `ViewingLead` |
| Won | `ConvertedLead` |
| Lost | `DisqualifiedLead` |
| First tracked incoming customer message | `Contact` |
| Confirmed office visit or property viewing | `Schedule` |
| Completed office visit | `OfficeVisitCompleted` |
| Completed property viewing | `PropertyViewingCompleted` |

`Schedule` includes a generic `content_name` distinguishing office visits from property viewings. Cancellation and rescheduling do not create another conversion. A won lead is not automatically a paid purchase. The CRM has no verified payment transaction from which to emit a `Purchase` event or revenue.

CRM events use `action_source: system_generated`, `custom_data.event_source: crm` and the configured `lead_event_source`. Customer matching uses a Meta Instant Form lead ID when present, or normalized, hashed email/phone. Optionally, hashed first/last name (`fn`/`ln`) derived from the contact name and the Meta click ID (`fbc`) recorded on the lead are also sent. No message text, notes or listing details are included. A click ID can still be entered manually in the lead editor.

## Instant Form (leadgen) ingestion

`server/meta/leadgen.ts` ingests Meta Instant Form submissions automatically. When the page webhook delivers a `leadgen` change, the app fetches the submitted fields (`created_time`, `field_data`) from the Graph API with the connected page token (requires the `leads_retrieval` permission), matches or creates the contact by email/phone, and attaches the `leadgen_id` as the lead's Meta lead ID. Repeated webhooks are idempotent per leadgen ID. A new lead created this way satisfies CAPI matching, so its `Lead` conversion event is queued automatically by the transaction hook. Lead Ads webhook subscriptions (`leadgen` field on the page) must be enabled in the Meta app dashboard; the shared `/api/webhooks/meta` endpoint and queue handle them with signature verification.

`META_CAPI_ACCESS_TOKEN` must be configured as a Cloudflare Worker secret (`wrangler secret put META_CAPI_ACCESS_TOKEN`); it is never stored in `wrangler.jsonc` or source control.

## Configuration and verification

Settings → Channels and calendar shows whether the dataset and token are configured, the dataset ID, the event map and whether test-event mode is active. A configured badge does not confirm delivery.

The application uses `META_DATASET_ID`, `META_CAPI_ACCESS_TOKEN`, `META_CAPI_API_VERSION` and `META_CAPI_LEAD_EVENT_SOURCE`. The optional `META_CAPI_TEST_EVENT_CODE` routes events to Meta's test stream. The repository currently specifies dataset `1134165906136665`; confirm that this is the intended CRM dataset in the owner's Events Manager. Keep token values out of source control and chat.

1. In Events Manager, connect the intended CRM dataset and confirm its Conversion Leads stage mapping. Use the names above for the corresponding CRM stages.
2. Verify test events in Events Manager using a test event code and synthetic matching data. The local `npm run meta:capi:test` script supports `--stage new|qualifying|qualified|viewing|won|lost` and `--milestone contact|office-scheduled|viewing-scheduled|office-completed|viewing-completed`. It requires a test code and at least one matching identifier.
3. Remove test-event mode for production traffic. Verify a real, authorized customer milestone in Events Manager and confirm the jobs Worker is running. Check that the intended ad account uses the dataset and selected conversion stage.

Existing events already delivered under the old `Lead` name are not replayed. Pending records retain their original event names. Live delivery and Meta's recognition of the configured dataset require verification in the owner's account.

## References

- [Meta Conversions API parameters](https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/)
- [Meta Lead Ads](https://developers.facebook.com/docs/marketing-api/guides/lead-ads/)
- [Meta Pixel and Conversions API overview](https://eventsmanager.facebook.com/business/tools/meta-pixel)
