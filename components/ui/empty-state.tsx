import { Inbox } from "lucide-react";

export function EmptyState({ title, description, action, icon }: { title: string; description: string; action?: React.ReactNode; icon?: React.ReactNode }) {
  return <div className="empty-state">{icon || <Inbox size={34} />}<h3 className="text-ink">{title}</h3><p className="mt-2 max-w-md small">{description}</p>{action && <div className="mt-5">{action}</div>}</div>;
}
