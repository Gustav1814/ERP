import { Wallet, ExternalLink, ShieldCheck, Zap } from 'lucide-react';

export default function PortfolioCard() {
  return (
    <div className="glass-card p-8 relative overflow-hidden flex flex-col gap-6 h-full">
      {/* Background Glow */}
      <div className="absolute -top-24 -right-24 w-64 h-64 bg-accent/20 blur-[100px] rounded-full" />
      <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-purple-500/10 blur-[100px] rounded-full" />

      <div className="flex items-center justify-between relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center">
            <Zap className="text-accent fill-accent" size={20} />
          </div>
          <span className="font-bold text-lg">Retrievent®</span>
        </div>
        <div className="bg-accent/20 text-accent text-[10px] px-2 py-1 rounded-lg font-bold uppercase tracking-wider">
          New
        </div>
      </div>

      <div className="relative z-10 mt-4">
        <h2 className="text-3xl font-bold leading-tight tracking-tight">
          Liquid Retrieval <br /> Portfolio
        </h2>
        <p className="text-text-dim text-sm mt-4 leading-relaxed">
          An all-in-one portfolio that helps you make smarter data retrieval investments into decentralized node networks.
        </p>
      </div>

      <div className="mt-auto space-y-3 relative z-10">
        <button className="w-full btn-primary py-4 flex items-center justify-center gap-3 text-sm font-bold shadow-xl shadow-accent/20">
          <Wallet size={18} />
          Connect with Wallet
        </button>
        <button className="w-full btn-secondary py-4 flex items-center justify-center gap-3 text-sm font-bold">
          <ShieldCheck size={18} />
          Enter a Node Address
        </button>
      </div>

      <div className="pt-6 border-t border-white/5 relative z-10 flex items-center justify-between">
        <div className="flex -space-x-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="w-8 h-8 rounded-full border-2 border-card bg-white/10 flex items-center justify-center overflow-hidden">
              <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${i * 123}`} alt="User" />
            </div>
          ))}
          <div className="w-8 h-8 rounded-full border-2 border-card bg-accent flex items-center justify-center text-[10px] font-bold">
            +2k
          </div>
        </div>
        <button className="text-text-dim hover:text-white transition-colors">
          <ExternalLink size={18} />
        </button>
      </div>
    </div>
  );
}
