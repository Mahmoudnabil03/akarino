# Akarino product improvement plan

## Brief for Codex

Implement the presentation and content features below in the existing Next.js 16, TypeScript, Cloudflare Workers, D1, Firebase, and Vitest application. Read AGENTS.md and the relevant installed Next.js documentation before changing code. Preserve existing uncommitted work. Use Arabic and English for every new interface string through the existing localization system. Do not deploy.

The owner requested the following operational outcomes. Lead assignment authority, role-based access, navigation restrictions, and bulk-upload permissions require a separate authorized access-control review and implementation. This plan covers the independent product work below. Do not treat UI visibility as a substitute for that review.

- Incoming leads should enter the admin queue and be assigned individually to sales agents.
- Sales should have a focused workspace without Settings, AI Controls, or Learning.
- All roles should be able to add individual units, search inventory, and check availability. Bulk spreadsheet imports are intended for admins.

## 1. Layout and inventory experience

Inspect `components/layout/app-shell.tsx`, `app/globals.css`, `components/inventory/inventory-workspace.tsx`, and the existing dashboard pages. Keep the current visual language and reuse shared controls.

- Organize navigation into clearly titled groups and keep the active page visible. Check collapsed navigation, long Arabic and English labels, and narrow screens.
- Make the inventory search, filters, availability status, and individual-unit form easy to find. Present unit reference, location, price, and last update consistently.
- Show explicit loading, empty, no-match, and save-error states. Preserve search and filters when returning from a unit detail.
- Check layouts in RTL and LTR at phone, tablet, and desktop widths. Verify keyboard navigation, visible focus, readable labels, and scrolling in dialogs.

## 2. Conversation sidebar and notes

Use `components/inbox/conversation-context.tsx` and the existing inbox workspace as the starting point. Inspect the existing note message type and lead notes before introducing storage.

- Arrange the sidebar into customer details, lead summary, labels, internal notes, and matching units. Keep the conversation readable when the sidebar collapses on small screens.
- Provide a note composer with an explicit internal-note label, save feedback, and a chronological note list showing author and time. Keep notes visually distinct from customer messages.
- Reuse existing note storage where suitable. If a separate record is necessary, document the relationship and migration, preserve existing notes, and test persistence after refresh.
- Test empty notes, multiple notes, save failure, and switching between conversations without carrying a draft into the wrong conversation.

## 3. AI-assisted lead labels

- Define a small bilingual vocabulary such as buying, renting, viewing requested, price inquiry, and follow-up needed. Keep labels separate from lead assignment.
- Derive suggested labels from the chat text and available lead fields. Return structured labels with a short supporting reason and confidence. Leave uncertain cases unlabeled for review.
- Update suggestions when new messages arrive. Preserve manually confirmed labels and let users correct suggestions. Avoid guessing sensitive traits.
- Show suggestions in the conversation sidebar and lead list. Distinguish suggested from confirmed labels and provide a clear empty state.
- Test Arabic, English, mixed-language chats, contradictory messages, missing context, and manual corrections.

## 4. Today news feed

Add an Egypt real-estate development news panel to the Today page. Start with five relevant publishers selected for coverage and diversity. This is an editorial shortlist, with no audience-ranking claim.

| Publisher | Starting page |
| --- | --- |
| Daily News Egypt | https://dailynewsegypt.com/category/business/real-estate-a-construction-/ |
| Invest-Gate | https://invest-gate.me/ |
| Egyptian Gazette | https://egyptian-gazette.com/business/real-estate/ |
| Mubasher Egypt | https://english.mubasher.info/news/eg/category/realEstate |
| Amwal Al Ghad | https://en.amwalalghad.com/category/c3-real-estate/ |

### Collection and filtering

- Check each publisher's available RSS or licensed feed and usage terms before implementation. Prefer supported feeds. Treat the URLs above as discovery pages and verify availability.
- Schedule collection every hour using the project's existing worker scheduling approach. Persist the last successful refresh and retain the previous feed if a publisher is temporarily unavailable.
- Store publisher, canonical article link, headline, publication time, fetched time, topic, and a short original summary. Link to the original article. Avoid copying full articles or unlicensed images.
- Include Egyptian residential, commercial, and mixed-use developments, project launches, construction milestones, deliveries, and relevant development policy. Exclude overseas projects, unrelated business news, advertisements, and individual property listings.
- Deduplicate by canonical URL and similar headlines about the same project. Sort by publication time and favor source diversity when stories are similarly recent. Never use fetch time as publication time.
- Limit the displayed feed to a manageable number of recent stories. Show publisher, publication date, headline, summary, original link, and last refresh time. Provide a manual refresh indicator and a clear stale or unavailable state.

### Verification

- Use fixtures for Arabic and English articles, duplicate coverage, missing dates, unrelated stories, and partial publisher outages.
- Verify the hourly schedule, repeat runs without duplicates, and persistence across refreshes. Test empty and stale feeds.
- Check that the Today page remains usable when collection fails. Show the feed without blocking the rest of the dashboard.

## Delivery sequence

1. Establish baseline checks and record existing workspace changes.
2. Finish responsive layout and individual inventory workflows.
3. Add the conversation sidebar and internal notes.
4. Add AI label suggestions and correction UI.
5. Add news collection, persistence, filtering, and the Today feed.
6. Run the relevant feature tests, typecheck, and lint. Review Arabic and English layouts at multiple widths. Document configuration and any source limitations for the owner.

Keep changes focused and add failing feature tests before implementation where practical. Do not deploy. Report unfinished work and any assumptions explicitly.
