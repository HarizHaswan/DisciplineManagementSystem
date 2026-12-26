import { FolderOpen } from 'lucide-react';

export default function EmptyState({ title, children, icon: Icon = FolderOpen }) {
  return <div role="status" className="empty-state">
    <span><Icon size={23} strokeWidth={1.75}/></span>
    <h3>{title}</h3>
    {children && <p>{children}</p>}
  </div>;
}

