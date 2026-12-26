import React from "react";

export function StarburstDoodle({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <path
        d="M32 6L34 26L53 16L37 31L58 34L36 37L49 54L33 39L28 59L28 39L10 49L25 34L6 29L27 29L15 11L30 26L32 6Z"
        fill="#111114"
        stroke="#111114"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SparkleDoodle({ className = "w-7 h-7", fill = "#C8FA2E" }: { className?: string; fill?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
      <path
        d="M24 4C25.5 16 32 22.5 44 24C32 25.5 25.5 32 24 44C22.5 32 16 25.5 4 24C16 22.5 22.5 16 24 4Z"
        fill={fill}
        stroke="#111114"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HeartDoodle({ className = "w-10 h-10", fill = "none" }: { className?: string; fill?: string }) {
  return (
    <svg viewBox="0 0 64 58" fill="none" aria-hidden="true" className={className}>
      <path
        d="M32 52C28 48 8 34 8 19C8 10.8 14.5 5 22 5C26.8 5 30.2 7.5 32 11C33.8 7.5 37.2 5 42 5C49.5 5 56 10.8 56 19C56 34 36 48 32 52Z"
        fill={fill}
        stroke="#111114"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SquiggleDoodle({ className = "w-16 h-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 88 72" fill="none" aria-hidden="true" className={className}>
      <path
        d="M4 60C18 46 28 32 22 18C17 7 32 4 38 14C45 25 32 46 48 48C64 50 66 24 84 18"
        stroke="#111114"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function VerifiedCheckBadge({
  tone = "lime",
  className = "w-5 h-5",
}: {
  tone?: "lime" | "yellow" | "coral" | "sky";
  className?: string;
}) {
  const bg =
    tone === "lime"
      ? "#C8FA2E"
      : tone === "yellow"
        ? "#FFE14D"
        : tone === "coral"
          ? "#FF6B86"
          : "#A9DCFF";
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="2" y="2" width="20" height="20" rx="6.5" fill={bg} stroke="#111114" strokeWidth="2.2" />
      <path
        d="M7.5 12.5L10.6 15.5L16.8 8.8"
        stroke="#111114"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TinyAsterisk({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <path d="M16 4V28M4 16H28M7.5 7.5L24.5 24.5M24.5 7.5L7.5 24.5" stroke="#111114" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}
