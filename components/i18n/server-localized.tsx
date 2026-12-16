import { getLanguage } from "@/lib/i18n/language";
import { localizeReactNode } from "@/lib/i18n/localize";
import { runWithLanguage } from "@/lib/i18n/server-language";

export async function ServerLocalized({ children }: { children: React.ReactNode }) {
  const language = await getLanguage();
  return <>{runWithLanguage(language, () => localizeReactNode(children, language))}</>;
}
