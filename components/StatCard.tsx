import { LucideIcon } from "lucide-react";

export default function StatCard({
  label,
  value,
  icon: Icon,
  tone = "brand",
  trend,
}: {
  label: string;
  value: string | number;
  icon: LucideIcon;
  tone?: "brand" | "mint" | "amber" | "rose";
  trend?: string;
}) {
  const toneMap: Record<string, string> = {
    brand: "bg-brand-50 text-brand-500",
    mint: "bg-emerald-50 text-accent-mint",
    amber: "bg-amber-50 text-accent-amber",
    rose: "bg-rose-50 text-accent-rose",
  };

  return (
    <div className="group rounded-xl2 border border-border bg-surface p-5 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-cardHover">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[12.5px] font-medium text-ink-500">{label}</p>
          <p className="mt-2 text-[26px] font-bold leading-none tracking-tight text-ink-900">
            {value}
          </p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${toneMap[tone]}`}>
          <Icon size={19} strokeWidth={2.2} />
        </div>
      </div>
      {trend && (
        <p className="mt-3 text-[12px] font-medium text-accent-mint">{trend}</p>
      )}
    </div>
  );
}
