import { Inbox } from 'lucide-react';

export function EmptyState({ title, description, action }) {
  return (
    <div className="state-box">
      <Inbox size={26} color="#64748b" aria-hidden="true" />
      <h3 className="state-title">{title}</h3>
      {description && <p className="state-desc">{description}</p>}
      {action}
    </div>
  );
}
