import fs from 'node:fs';
const files=[
  ['app/(dashboard)/inbox/page.tsx','InboxWorkspace'],
  ['app/(dashboard)/inventory/page.tsx','InventoryWorkspace'],
  ['app/(dashboard)/leads/page.tsx','LeadsWorkspace'],
  ['app/(dashboard)/calendar/page.tsx','CalendarWorkspace'],
  ['app/(dashboard)/settings/page.tsx','SettingsWorkspace'],
  ['app/(dashboard)/ai-studio/page.tsx','AiStudioWorkspace'],
];
for (const [p,name] of files){
  let s=fs.readFileSync(p,'utf8');
  if(!s.includes('ServerLocalized')){
    s=s.replace(`import { getAppState } from "@/server/db/repository";`,`import { getAppState } from "@/server/db/repository";\nimport { ServerLocalized } from "@/components/i18n/server-localized";`);
  }
  if(!s.includes('<ServerLocalized>')){
    s=s.replace(`return <${name}`, `return <ServerLocalized><${name}`);
    s=s.replace('/>;','/></ServerLocalized>;');
  }
  fs.writeFileSync(p,s); console.log('ok',p);
}
