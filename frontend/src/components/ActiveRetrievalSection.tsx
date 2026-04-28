import { 
  RefreshCcw, 
  ExternalLink, 
  Share2, 
  Maximize2, 
  Plus, 
  ChevronRight,
  Info,
  Activity,
  Shield,
  Award
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState, ReactNode } from 'react';
import { cn } from '@/src/lib/utils';

export default function ActiveRetrievalSection() {
  const [period, setPeriod] = useState(4);

  return (
    <div className="glass-card p-8 flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-text-dim text-xs font-bold uppercase tracking-widest mb-1">Your active retrievals</h3>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold">Node Avalanche (AVAX)</h2>
            <div className="w-6 h-6 bg-red-500 rounded-full flex items-center justify-center text-[10px] font-bold">A</div>
            <div className="flex items-center gap-2 ml-2">
              <button className="w-8 h-8 bg-white/5 rounded-lg flex items-center justify-center text-text-dim hover:text-white transition-colors">
                <Share2 size={14} />
              </button>
              <button className="w-8 h-8 bg-white/5 rounded-lg flex items-center justify-center text-text-dim hover:text-white transition-colors">
                <ExternalLink size={14} />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-text-dim hover:text-white transition-colors">
            <Activity size={20} />
          </button>
          <button className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-text-dim hover:text-white transition-colors">
            <Plus size={20} />
          </button>
          <button className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-text-dim hover:text-white transition-colors">
            <RefreshCcw size={20} />
          </button>
          <button className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-text-dim hover:text-white transition-colors">
            <Maximize2 size={20} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
        <div className="lg:col-span-2 flex flex-col gap-8">
          <div>
            <div className="flex items-center gap-2 text-text-dim mb-2">
              <RefreshCcw size={12} className="animate-spin-slow" />
              <span className="text-[10px] font-medium">Last Update — 45 minutes ago</span>
            </div>
            <div className="flex items-end gap-4">
              <h1 className="text-6xl font-bold tracking-tighter">31.39686</h1>
              <div className="flex gap-2 mb-2">
                <button className="bg-accent text-white px-6 py-2 rounded-xl text-xs font-bold hover:bg-accent-hover transition-all">Upgrade</button>
                <button className="bg-white/5 text-white px-6 py-2 rounded-xl text-xs font-bold hover:bg-white/10 transition-all border border-white/10">Unstake</button>
              </div>
            </div>
            <p className="text-text-dim text-xs mt-2 font-medium">Current Retrieval Balance, AVAX</p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 pt-8 border-t border-white/5">
            <StatItem icon={<Activity size={14} />} label="Momentum" value="Growth dynamics" />
            <StatItem icon={<Info size={14} />} label="General" value="Overview" />
            <StatItem icon={<Shield size={14} />} label="Risk" value="Risk assessment" />
            <StatItem icon={<Award size={14} />} label="Reward" value="Expected profit" />
          </div>
        </div>

        <div className="bg-white/5 rounded-3xl p-8 border border-white/5 flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-bold text-sm">Investment Period</h4>
              <p className="text-[10px] text-text-dim font-medium">Contribution Period (Month)</p>
            </div>
            <div className="bg-white/10 px-3 py-1 rounded-lg text-[10px] font-bold">6 Month</div>
          </div>

          <div className="relative pt-8 pb-4">
            <div className="h-1 bg-white/10 rounded-full w-full relative">
              <div className="absolute top-0 left-0 h-full bg-accent rounded-full" style={{ width: `${(period / 12) * 100}%` }} />
              <div 
                className="absolute -top-3 w-8 h-8 bg-accent rounded-full border-4 border-card flex items-center justify-center shadow-xl shadow-accent/40 cursor-grab active:cursor-grabbing transition-transform hover:scale-110"
                style={{ left: `calc(${(period / 12) * 100}% - 16px)` }}
              >
                <div className="w-1 h-3 bg-white/40 rounded-full mx-0.5" />
                <div className="w-1 h-3 bg-white/40 rounded-full mx-0.5" />
              </div>
              
              <div 
                className="absolute -top-12 px-3 py-1.5 bg-accent rounded-xl text-[10px] font-bold shadow-xl shadow-accent/20"
                style={{ left: `calc(${(period / 12) * 100}% - 24px)` }}
              >
                {period} Month
              </div>
            </div>
            
            <div className="flex justify-between mt-6">
              {[1, 3, 6, 9, 12].map((m) => (
                <button 
                  key={m} 
                  onClick={() => setPeriod(m)}
                  className={cn(
                    "text-[10px] font-bold transition-colors",
                    period === m ? "text-white" : "text-text-dim hover:text-white"
                  )}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatItem({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 group cursor-pointer">
      <div className="flex items-center gap-2 text-text-dim group-hover:text-white transition-colors">
        {icon}
        <span className="text-[10px] font-bold uppercase tracking-wider">{label}</span>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-text-dim group-hover:text-white transition-colors">{value}</span>
        <ChevronRight size={12} className="text-text-dim opacity-0 group-hover:opacity-100 transition-all transform group-hover:translate-x-1" />
      </div>
    </div>
  );
}
