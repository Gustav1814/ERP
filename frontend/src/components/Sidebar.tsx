import { 
  LayoutDashboard, 
  Database, 
  Server, 
  Calculator, 
  Code2, 
  Layers, 
  Activity,
  ChevronDown,
  Zap
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { ACTIVE_RETRIEVALS } from '@/src/types';
import { ReactNode } from 'react';

export default function Sidebar() {
  return (
    <aside className="w-64 bg-sidebar border-r border-border flex flex-col h-screen sticky top-0">
      <div className="p-6 flex items-center gap-3">
        <div className="w-10 h-10 bg-accent rounded-xl flex items-center justify-center">
          <Zap className="text-white fill-white" size={24} />
        </div>
        <div>
          <h1 className="font-bold text-xl tracking-tight">Retrievent</h1>
          <p className="text-[10px] text-text-dim uppercase tracking-widest font-semibold">Remote Retrieval</p>
        </div>
      </div>

      <nav className="flex-1 px-4 space-y-1 overflow-y-auto py-4">
        <div className="flex gap-2 mb-6 px-2">
          <button className="flex-1 py-2 bg-white/10 rounded-lg text-xs font-medium">Retrieval</button>
          <button className="flex-1 py-2 text-text-dim text-xs font-medium hover:text-white">Storage</button>
        </div>

        <NavItem icon={<LayoutDashboard size={20} />} label="Dashboard" active />
        <NavItem icon={<Database size={20} />} label="Assets" />
        <NavItem icon={<Server size={20} />} label="Nodes" />
        <NavItem icon={<Calculator size={20} />} label="Estimator" />
        <NavItem icon={<Code2 size={20} />} label="API Access" />
        <NavItem icon={<Layers size={20} />} label="Liquid Pooling" badge="Beta" />

        <div className="pt-8 pb-2 px-4 flex items-center justify-between">
          <span className="text-[10px] font-bold text-text-dim uppercase tracking-wider">Active Nodes</span>
          <div className="bg-accent/20 text-accent text-[10px] px-2 py-0.5 rounded-full font-bold">6</div>
        </div>

        {ACTIVE_RETRIEVALS.map((retrieval) => (
          <div key={retrieval.id} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5 rounded-xl cursor-pointer group">
            <div className="w-8 h-8 bg-white/5 rounded-lg flex items-center justify-center text-lg group-hover:bg-white/10 transition-colors">
              {retrieval.icon}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium truncate">{retrieval.name}</p>
              <p className="text-[10px] text-text-dim">{retrieval.amount}</p>
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4">
        <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
          <p className="text-[10px] font-bold text-text-dim uppercase mb-2">System Status</p>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            <span className="text-xs font-medium">All systems operational</span>
          </div>
        </div>
      </div>
    </aside>
  );
}

function NavItem({ icon, label, active, badge }: { icon: ReactNode; label: string; active?: boolean; badge?: string }) {
  return (
    <a href="#" className={cn("nav-item", active && "active")}>
      {icon}
      <span className="flex-1 font-medium text-sm">{label}</span>
      {badge && (
        <span className="bg-accent/20 text-accent text-[10px] px-1.5 py-0.5 rounded-md font-bold">
          {badge}
        </span>
      )}
    </a>
  );
}
