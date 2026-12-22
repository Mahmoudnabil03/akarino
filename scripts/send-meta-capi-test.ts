import { buildCapiLeadEvent, postCapiEvent } from "../server/meta/capi-payload";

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
  const eventTimeArg = argument("event-time") || process.env.CAPI_TEST_EVENT_TIME;
  const eventTime = eventTimeArg ? Number(eventTimeArg) : Math.floor(Date.now() / 1000);

  if (!datasetId || !accessToken) {
    console.error("META_DATASET_ID and META_CAPI_ACCESS_TOKEN are required.");
    process.exit(1);
  }
  const event = buildCapiLeadEvent({
    leadId: "test-lead",
    stage: "new",
    eventTime,
    leadEventSource,
    email,
    phone,
    metaLeadId,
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
