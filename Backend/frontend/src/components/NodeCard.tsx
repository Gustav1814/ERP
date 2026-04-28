import { ArrowUpRight, TrendingUp, TrendingDown } from 'lucide-react';
import { AreaChart, Area, ResponsiveContainer } from 'recharts';
import { RetrievalNode } from '@/src/types';
import { cn } from '@/src/lib/utils';

export default function NodeCard({ node }: { node: RetrievalNode }) {
  const isPositive = node.change > 0;

  return (
    <div className="glass-card p-6 flex flex-col gap-4 group cursor-pointer hover:border-accent/30 transition-all duration-300">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
            {node.icon}
          </div>
          <div>
            <p className="text-[10px] text-text-dim font-bold uppercase tracking-wider">Retrieval Node</p>
            <h3 className="font-bold text-sm">{node.name}</h3>
          </div>
        </div>
        <button className="w-8 h-8 bg-white/5 rounded-full flex items-center justify-center text-text-dim hover:text-white hover:bg-white/10 transition-all">
          <ArrowUpRight size={16} />
        </button>
      </div>

      <div className="mt-2">
        <p className="text-text-dim text-xs font-medium">Transfer Speed</p>
        <div className="flex items-end gap-3">
          <h2 className="text-2xl font-bold tracking-tight">{node.speed}</h2>
          <div className={cn(
            "flex items-center gap-1 text-[10px] font-bold mb-1 px-1.5 py-0.5 rounded-md",
            isPositive ? "text-green-400 bg-green-400/10" : "text-red-400 bg-red-400/10"
          )}>
            {isPositive ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
            {isPositive ? '+' : ''}{node.change}%
          </div>
        </div>
      </div>

      <div className="h-20 w-full mt-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={node.trend}>
            <defs>
              <linearGradient id={`gradient-${node.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={isPositive ? "#4ade80" : "#f87171"} stopOpacity={0.3}/>
                <stop offset="95%" stopColor={isPositive ? "#4ade80" : "#f87171"} stopOpacity={0}/>
              </linearGradient>
            </defs>
            <Area 
              type="monotone" 
              dataKey="value" 
              stroke={isPositive ? "#4ade80" : "#f87171"} 
              strokeWidth={2}
              fillOpacity={1} 
              fill={`url(#gradient-${node.id})`} 
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-white/5">
        <span className="text-[10px] text-text-dim font-bold uppercase">Latency</span>
        <span className="text-xs font-bold">{node.latency}</span>
      </div>
    </div>
  );
}
