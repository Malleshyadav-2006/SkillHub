import { FileEdit, FileText, Globe, KeyRound, Package, Terminal } from "lucide-react";

const PERM_META: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  reads_files: { label: "Reads files", icon: FileText, tone: "bg-[#121824] border-[#243043] text-[#c3cede]" },
  writes_files: { label: "Writes files", icon: FileEdit, tone: "bg-[#121824] border-[#243043] text-[#c3cede]" },
  runs_commands: { label: "Shell", icon: Terminal, tone: "bg-amber-500/[0.08] border-amber-500/25 text-amber-200/95" },
  uses_network: { label: "Network", icon: Globe, tone: "bg-sky-500/[0.08] border-sky-400/25 text-sky-200/95" },
  reads_env: { label: "Env vars", icon: KeyRound, tone: "bg-amber-500/[0.08] border-amber-500/25 text-amber-200/95" },
  installs_packages: { label: "Installs pkgs", icon: Package, tone: "bg-rose-500/[0.08] border-rose-500/25 text-rose-200/95" },
};

export function PermissionPills({ labels, max }: { labels: string[]; max?: number }) {
  if (!labels.length) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-code text-emerald-300/80">
        No risky permissions
      </span>
    );
  }
  const visible = max ? labels.slice(0, max) : labels;
  const hiddenCount = max && labels.length > max ? labels.length - max : 0;

  return (
    <div className="flex flex-wrap gap-1.5">
      {visible.map((perm) => {
        const meta = PERM_META[perm] || {
          label: perm.replaceAll("_", " "),
          icon: FileText,
          tone: "bg-[#121824] border-[#243043] text-[#c3cede]",
        };
        const Icon = meta.icon;
        return (
          <span
            key={perm}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${meta.tone}`}
          >
            <Icon className="h-3 w-3 opacity-85" />
            {meta.label}
          </span>
        );
      })}
      {hiddenCount > 0 && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#232d3f] bg-[#111722] text-[11px] font-mono-code text-[#8b98ae]">
          +{hiddenCount}
        </span>
      )}
    </div>
  );
}
