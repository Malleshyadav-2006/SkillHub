import { FileText, FileEdit, Globe, KeyRound, Package, Terminal } from "lucide-react";

const PERM_META: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; risky?: boolean }> = {
  reads_files: { label: "Reads files", icon: FileText },
  writes_files: { label: "Writes files", icon: FileEdit },
  runs_commands: { label: "Runs commands", icon: Terminal, risky: true },
  uses_network: { label: "Uses network", icon: Globe, risky: true },
  reads_env: { label: "Reads env vars", icon: KeyRound, risky: true },
  installs_packages: { label: "Installs packages", icon: Package, risky: true },
};

export function PermissionPills({ labels }: { labels: string[] }) {
  if (!labels.length) {
    return <span className="text-xs text-[#8b95a7]">No sensitive permissions detected</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {labels.map((perm) => {
        const meta = PERM_META[perm] || { label: perm, icon: FileText };
        const Icon = meta.icon;
        const tone = meta.risky
          ? "bg-amber-500/8 border-amber-500/25 text-amber-200/90"
          : "bg-[#171c26] border-[#263042] text-[#c3cede]";
        return (
          <span key={perm} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] ${tone}`}>
            <Icon className="h-3 w-3 opacity-80" />
            {meta.label}
          </span>
        );
      })}
    </div>
  );
}
