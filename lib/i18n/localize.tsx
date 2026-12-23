import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { translateExact, translateText } from "./translate";
import type { Language } from "./types";

const localizedProps = new Set(["title", "description", "label", "placeholder", "aria-label", "alt", "subject", "heading"]);

// True for anything React accepts as a child; plain objects (store records, plugin
// registries) are data, not children.
function isReactNodeLike(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  const type = typeof value;
  if (type === "string" || type === "number" || type === "boolean") return true;
  if (Array.isArray(value)) return value.every(isReactNodeLike);
  return isValidElement(value);
}

export function localizeReactNode(node: ReactNode, language: Language): ReactNode {
  if (language === "ar") return node;
  if (typeof node === "string") return translateText(node, language);
  if (typeof node === "number" || node === null || node === undefined || typeof node === "boolean") return node;
  if (Array.isArray(node)) {
    // Children.map keeps key bookkeeping correct for real children arrays. Props arrays
    // can carry plain data objects (agents, leads, plugin registries, …) that React 19's
    // Children.map rejects with "Objects are not valid as a React child", so those pass
    // through a plain map; non-element items fall through unchanged below.
    if (node.every(isReactNodeLike)) return Children.map(node, (child) => localizeReactNode(child, language));
    return node.map((child) => localizeReactNode(child, language));
  }
  if (!isValidElement(node)) return node;
  const element = node as ReactElement<Record<string, unknown>>;
  if (element.props && typeof element.props === "object" && "data-no-translate" in element.props && element.props["data-no-translate"]) return node;
  if (element.props && typeof element.props === "object" && "data-translate-exact" in element.props && element.props["data-translate-exact"]) {
    // User-authored content: translate only when the full string has an exact dictionary entry
    // (e.g. seeded demo data). Otherwise leave the original text untouched instead of replacing
    // individual Arabic words inside customer messages or notes.
    const exactProps: Record<string, unknown> = { ...(element.props as Record<string, unknown>) };
    if (typeof exactProps.children === "string") {
      const raw = exactProps.children;
      const trimmed = raw.trim();
      const exact = trimmed ? translateExact(trimmed, language) : trimmed;
      if (exact !== trimmed) exactProps.children = raw.replace(trimmed, exact);
    }
    return cloneElement(element, exactProps);
  }
  const props: Record<string, unknown> = { ...(element.props as Record<string, unknown>) };
  Object.entries(props).forEach(([key, value]) => {
    if (key === "children" || key === "key" || key === "ref") return;
    if (localizedProps.has(key) && typeof value === "string") { props[key] = translateText(value, language); return; }
    // Recurse into ReactNode-valued props (e.g. PageHeader `actions`, Modal `footer`, icons)
    // so JSX passed as a prop is translated too, not just children.
    if (Array.isArray(value) || isValidElement(value)) props[key] = localizeReactNode(value as ReactNode, language);
  });
  if (props.dir === "rtl") props.dir = "ltr";
  // Textarea values are content (the DOM text node mirrors `value`), so translate
  // exact known strings for display. Unedited controlled fields still send the
  // original state value because only the rendered prop is translated.
  if (element.type === "textarea") {
    for (const key of ["value", "defaultValue"]) {
      const value = props[key];
      if (typeof value === "string" && value.trim()) props[key] = translateExact(value, language);
    }
  }
  if ("children" in props) props.children = localizeReactNode(props.children as ReactNode, language);
  return cloneElement(element, props);
}
