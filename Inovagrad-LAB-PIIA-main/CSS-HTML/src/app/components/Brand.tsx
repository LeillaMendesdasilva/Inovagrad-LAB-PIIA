import { BarChart3 } from "lucide-react";

export function Brand() {
  return (
    <div className="flex items-center gap-3">
      <div className="relative grid h-10 w-10 place-items-center rounded-xl bg-accent text-accent-foreground">
        <BarChart3 size={20} />
        <i className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-background bg-sky-400" />
      </div>
      <div className="text-left">
        <p className="font-display text-xl font-bold leading-none tracking-wide">EconoGraph</p>
        <p className="mt-1 text-[8px] font-bold uppercase tracking-[.22em] text-accent">Viabilidade inteligente</p>
      </div>
    </div>
  );
}
