# AI automation progress

## Model

The `AI` binding uses `AI_MODEL`, currently `@cf/google/gemma-4-26b-a4b-it`. Cloudflare lists $0.10 per million input tokens and $0.30 per million output tokens. Egyptian Arabic and Franco-Arabic fluency and live JSON mode have not been verified. The wrapper validates output, retries once with a schema in the prompt, and returns no result on failure.

## Phase status

1. Leads are grouped by stage with last activity and the next appointment. Server-side role enforcement and isolation tests remain incomplete.
2. Saved drafts trigger message analysis. Allowed stage changes require confidence of at least 0.85 and matching evidence. Won and Lost remain human decisions. Changes are recorded in the audit log. Review cards show proposals and knowledge references. Processing depends on the existing ingestion and supervised-draft workflow.
3. Explicitly confirmed office visits and uniquely identified property viewings can be booked in the local calendar. Ambiguous times, conflicts and unassigned leads require review. Existing calendar controls support manual rescheduling and cancellation. Automatic Google synchronization and automatic changes to existing bookings remain incomplete.
4. PDF conversion and source-linked extraction helpers are present. The project editor supports proposed versions, approval and archiving the previous approved version. PDF upload, original-file storage and the connection from conversion to the editor remain incomplete.
5. AI Studio includes a project library grouped by developer and compound, with Arabic and English search, location, developer, unit, price and delivery-year filters. Expired offers can be shown and are excluded from AI retrieval. Drafts display referenced knowledge. A separate knowledge page for every role and links to stored source PDFs remain incomplete.

## Stage transitions

| Current | Allowed next |
| --- | --- |
| New | Qualifying |
| Qualifying | Qualified |
| Qualified | Viewing |
| Viewing | Qualified, Won, Lost |
| Won | Manual review |
| Lost | Manual review |

Won and Lost always require human review. There is no reservation-paid stage in the current data model.

## Checks

Run `npm test`, `npm run typecheck` and `npm run lint`. Tests use simulated model responses. The Egyptian examples exercise deterministic rules using human-labelled proposals. Live inference, PDF conversion and end-to-end booking have not been verified on Cloudflare. No deployment was performed.
