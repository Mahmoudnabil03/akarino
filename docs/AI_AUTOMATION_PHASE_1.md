# Phase 1 progress

## Existing application

- Next.js 16 and TypeScript, with Vitest.
- Firebase is the configured authentication technology.
- Roles in the data model are admin, manager and agent.
- Cloudflare D1 stores the application document in `app_store`. Local development uses a file store. Drizzle is also present in the project.
- The channel model includes private conversations and comments for WhatsApp, Messenger, Instagram, TikTok, YouTube and the simulator.
- The calendar supports property viewings and office visits.
- No Workers AI binding was found in the Wrangler configurations. The requested model is listed in the [Cloudflare catalog](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/).

## Stage transition proposal

| Current stage | Proposed next stages |
| --- | --- |
| New | Qualifying |
| Qualifying | Qualified |
| Qualified | Viewing |
| Viewing | Qualified, Won, Lost |
| Won | Manual reopening |
| Lost | Manual reopening |

Won and Lost require a person. There is no reservation-paid stage in the current model. This proposal does not change stage behavior.

## Changes delivered

The Leads page defaults to stage groups, showing last activity and the next confirmed viewing or office visit. The previous table remains available. The grouping uses the data already supplied to the page.

## Outstanding

The requested server-side access-control changes and direct-API isolation tests are not included. Their correctness has not been established by this work. Phase 1 is therefore incomplete.

No migrations or bindings are needed for the grouped view. No deployment was performed.
