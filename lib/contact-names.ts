// Name given to contacts when a channel does not supply a real profile name. Messenger and
// Instagram webhooks only carry a scoped user id, so ingestion falls back to these labels
// until the profile is fetched from Meta's Graph API.
const placeholderContactNames = new Set(["عميل Messenger", "عميل Instagram", "معلق"]);

export function isPlaceholderContactName(name: string | undefined): boolean {
  const value = (name || "").trim();
  if (!value) return true;
  return placeholderContactNames.has(value) || value.startsWith("عميل نموذج");
}
