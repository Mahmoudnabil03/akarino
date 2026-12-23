import { buildCapiLeadEvent, postCapiEvent } from "../server/meta/capi-payload";
import { CAPI_STAGE_NAMES } from "../lib/meta-crm-events";
import type { Lead } from "../server/db/types";

// Sends one Meta Conversion Leads CRM event directly to the Graph API endpoint. Useful for
// verifying the dataset access token and payload before/after wiring production traffic.
//
// Usage:
//   META_DATASET_ID=1134165906136665 META_CAPI_ACCESS_TOKEN=... \
//   META_CAPI_TEST_EVENT_CODE=TEST123 \
//   npm run meta:capi:test -- --email lead@example.com --phone +201005550182 \
//     --lead-id 1234567890123456 --event-time 1766400000
//
// Values can also come from env: CAPI_TEST_EMAIL, CAPI_TEST_PHONE, CAPI_TEST_LEAD_ID,
// CAPI_TEST_EVENT_TIME. The test_event_code is optional for production events but required
// for the event to show in Events Manager > Test Events.

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0) return process.argv[index + 1];
  const prefixed = process.argv.find((value) => value.startsWith(`--${name}=`));
  return prefixed?.slice(name.length + 3);
}

async function main() {
  const datasetId = process.env.META_DATASET_ID || argument("dataset-id") || "";
  const accessToken = process.env.META_CAPI_ACCESS_TOKEN || "";
  const apiVersion = process.env.META_CAPI_API_VERSION || "v27.0";
  const leadEventSource = process.env.META_CAPI_LEAD_EVENT_SOURCE || "Akarino";
  const testEventCode = process.env.META_CAPI_TEST_EVENT_CODE || argument("test-code") || undefined;
  const email = argument("email") || process.env.CAPI_TEST_EMAIL;
  const phone = argument("phone") || process.env.CAPI_TEST_PHONE;
  const metaLeadId = argument("lead-id") || process.env.CAPI_TEST_LEAD_ID;
  const fbc = argument("fbc") || process.env.CAPI_TEST_FBC;
  const firstName = argument("first-name") || process.env.CAPI_TEST_FIRST_NAME;
  const lastName = argument("last-name") || process.env.CAPI_TEST_LAST_NAME;
  const eventTimeArg = argument("event-time") || process.env.CAPI_TEST_EVENT_TIME;
  const eventTime = eventTimeArg ? Number(eventTimeArg) : Math.floor(Date.now() / 1000);
  const stage = argument("stage") || "new";
  const milestone = argument("milestone");
  const milestones: Record<string, { name: string; content?: string }> = {
    contact: { name: "Contact" }, "office-scheduled": { name: "Schedule", content: "Office visit" },
    "viewing-scheduled": { name: "Schedule", content: "Property viewing" },
    "office-completed": { name: "OfficeVisitCompleted", content: "Office visit" },
    "viewing-completed": { name: "PropertyViewingCompleted", content: "Property viewing" },
  };

  if (!datasetId || !accessToken) {
    console.error("META_DATASET_ID and META_CAPI_ACCESS_TOKEN are required.");
    process.exit(1);
  }
  if (!testEventCode || !Object.hasOwn(CAPI_STAGE_NAMES, stage) || (milestone && !Object.hasOwn(milestones, milestone))) {
    console.error("Provide a test event code and a valid --stage or --milestone.");
    process.exit(1);
  }
  const selected = milestone ? milestones[milestone] : undefined;
  const event = buildCapiLeadEvent({
    leadId: "test-lead",
    stage: stage as Lead["qualification"],
    eventTime,
    leadEventSource,
    email,
    phone,
    metaLeadId,
    fbc,
    firstName,
    lastName,
    eventName: selected?.name || CAPI_STAGE_NAMES[stage as Lead["qualification"]],
    contentName: selected?.content,
    eventId: `akarino:test:${Date.now()}`,
  });
  if (!event) {
    console.error("Provide at least one of --email, --phone, or --lead-id (15-17 digits).");
    process.exit(1);
  }
  const result = await postCapiEvent({ datasetId, accessToken, apiVersion, testEventCode }, event);
  const output = {
    endpoint: `https://graph.facebook.com/${apiVersion}/${datasetId}/events`,
    testEventCode: testEventCode ? "[set]" : undefined,
    eventName: event.event_name,
    eventTime: event.event_time,
    userDataFields: Object.keys(event.user_data),
    ...result,
  };
  console.log(JSON.stringify(output, null, 2));
  if (!result.ok) process.exit(1);
}

void main();
