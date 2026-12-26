import { FileEdit, FileText, Globe, KeyRound, Package, Terminal } from "lucide-react";

const PERM_META: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  reads_files: { label: "Reads files", icon: FileText, tone: "bg-[#F3F6FF] text-[#111114]" },
  writes_files: { label: "Writes files", icon: FileEdit, tone: "bg-[#FFF3EA] text-[#111114]" },
  runs_commands: { label: "Shell", icon: Terminal, tone: "bg-[#FFF099] text-[#111114]" },
  uses_network: { label: "Network", icon: Globe, tone: "bg-[#BFE5FF] text-[#111114]" },
  reads_env: { label: "Env vars", icon: KeyRound, tone: "bg-[#FFE14D] text-[#111114]" },
  installs_packages: { label: "Installs pkgs", icon: Package, tone: "bg-[#FFD1DA] text-[#111114]" },
};

export function PermissionPills({ labels, max }: { labels: string[]; max?: number }) {
  if (!labels.length) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFFFAD] border-2 border-[#111114] text-[10px] font-mono-code font-bold text-[#111114] w-fit">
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
          tone: "bg-[#F3F4F6] text-[#111114]",
        };
        const Icon = meta.icon;
        return (
          <span
            key={perm}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border-[1.5px] border-[#111114] text-[10px] font-bold ${meta.tone}`}
          >
            <Icon className="h-3 w-3 stroke-[2.3]" />
            {meta.label}
          </span>
        );
      })}
      {hiddenCount > 0 && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full border-[1.5px] border-[#111114] bg-white text-[10px] font-mono-code font-bold text-[#111114]">
          +{hiddenCount}
        </span>
      )}
    </div>
  );
}
