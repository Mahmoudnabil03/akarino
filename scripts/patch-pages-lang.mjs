import fs from 'node:fs';
const files = [
  'app/(dashboard)/today/page.tsx',
  'app/(dashboard)/analytics/page.tsx',
  'app/(dashboard)/review/page.tsx',
];
for (const p of files) {
  let s = fs.readFileSync(p,'utf8');
  if (!s.includes('runWithLanguage')) {
    s = s.replace('import { ServerLocalized } from "@/components/i18n/server-localized";', 'import { ServerLocalized } from "@/components/i18n/server-localized";\nimport { runWithLanguage } from "@/lib/i18n/server-language";\nimport { getLanguage } from "@/lib/i18n/language";');
    s = s.replace('export default async function', 'export default async function');
    // wrap body
    s = s.replace(/return <ServerLocalized>([\s\S]*?)<\/ServerLocalized>;\n}/m, (m, inner) => {
      return "const language = await getLanguage();\n  return runWithLanguage(language, () => <ServerLocalized>" + inner + "</ServerLocalized>);\n}";
    });
    fs.writeFileSync(p,s); console.log('patched',p);
  } else console.log('skip',p);
}
