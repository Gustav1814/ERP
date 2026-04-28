import { Search, Bell, Settings, User, ChevronDown } from 'lucide-react';

export default function TopBar() {
  return (
    <header className="h-20 border-b border-border flex items-center justify-between px-8 bg-background/50 backdrop-blur-md sticky top-0 z-10">
      <div className="flex items-center gap-6 flex-1 max-w-xl">
        <div className="flex items-center gap-3 bg-white/5 px-4 py-2.5 rounded-2xl border border-white/5 flex-1">
          <Search size={18} className="text-text-dim" />
          <input 
            type="text" 
            placeholder="Search nodes, datasets, or transactions..." 
            className="bg-transparent border-none outline-none text-sm w-full placeholder:text-text-dim"
          />
          <div className="flex items-center gap-1 bg-white/10 px-1.5 py-0.5 rounded text-[10px] font-bold text-text-dim">
            <span>⌘</span>
            <span>K</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-6">
        <div className="flex items-center gap-4 border-r border-border pr-6">
          <button className="btn-primary flex items-center gap-2">
            <span>Deposit</span>
            <div className="w-4 h-4 bg-white/20 rounded-full flex items-center justify-center">
              <span className="text-[10px]">+</span>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-4">
          <button className="w-10 h-10 flex items-center justify-center text-text-dim hover:text-white transition-colors relative">
            <Bell size={20} />
            <div className="absolute top-2 right-2 w-2 h-2 bg-accent rounded-full border-2 border-background" />
          </button>
          <button className="w-10 h-10 flex items-center justify-center text-text-dim hover:text-white transition-colors">
            <Settings size={20} />
          </button>
          
          <div className="flex items-center gap-3 pl-2 cursor-pointer group">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-accent to-purple-400 p-0.5">
              <div className="w-full h-full rounded-full bg-background flex items-center justify-center overflow-hidden">
                <img 
                  src="https://api.dicebear.com/7.x/avataaars/svg?seed=Ryan" 
                  alt="Avatar" 
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="hidden md:block">
              <p className="text-sm font-bold group-hover:text-accent transition-colors">Ryan Crawford</p>
              <div className="flex items-center gap-1">
                <span className="text-[10px] bg-accent/20 text-accent px-1 rounded font-bold uppercase">Pro</span>
                <ChevronDown size={12} className="text-text-dim" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
