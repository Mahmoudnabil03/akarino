import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { translateText } from "./translate";
import type { Language } from "./types";

const localizedProps = new Set(["title", "description", "label", "placeholder", "aria-label", "alt", "subject", "heading"]);

export function localizeReactNode(node: ReactNode, language: Language): ReactNode {
  if (language === "ar") return node;
  if (typeof node === "string") return translateText(node, language);
  if (typeof node === "number" || node === null || node === undefined || typeof node === "boolean") return node;
  if (Array.isArray(node)) return Children.map(node, (child) => localizeReactNode(child, language));
  if (!isValidElement(node)) return node;
  const element = node as ReactElement<Record<string, unknown>>;
  if (element.props && typeof element.props === "object" && "data-no-translate" in element.props && element.props["data-no-translate"]) return node;
  const props: Record<string, unknown> = { ...(element.props as Record<string, unknown>) };
  Object.entries(props).forEach(([key, value]) => {
    if (key === "children" || key === "key" || key === "ref") return;
    if (localizedProps.has(key) && typeof value === "string") { props[key] = translateText(value, language); return; }
    // Recurse into ReactNode-valued props (e.g. PageHeader `actions`, Modal `footer`, icons)
    // so JSX passed as a prop is translated too, not just children.
    if (Array.isArray(value) || isValidElement(value)) props[key] = localizeReactNode(value as ReactNode, language);
  });
  if (props.dir === "rtl") props.dir = "ltr";
  if ("children" in props) props.children = localizeReactNode(props.children as ReactNode, language);
  return cloneElement(element, props);
}
