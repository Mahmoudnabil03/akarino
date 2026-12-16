import { AsyncLocalStorage } from "node:async_hooks";
import type { Language } from "@/lib/i18n/types";

const storage = new AsyncLocalStorage<Language>();

export function runWithLanguage<T>(language: Language, fn: () => T): T {
  return storage.run(language, fn);
}

export function getServerLanguage(): Language | undefined {
  return storage.getStore();
}

declare global {
  var __akarinoGetServerLanguage: (() => Language | undefined) | undefined;
}
globalThis.__akarinoGetServerLanguage = getServerLanguage;
