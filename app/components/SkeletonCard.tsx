"use client";

export type SkeletonCardProps = {
  /** Preset layout sizing */
  variant?: "full" | "compact";
  /** Number of bullet rows to render (overridden by `rows` if provided) */
  bullets?: number;
  /** Total number of content rows (overrides `bullets`) */
  rows?: number;
  /** Whether to include the image placeholder at the top */
  showImage?: boolean;
  /** Whether to include the subtle sources row at the bottom */
  showSources?: boolean;
  /** Whether to include the color-note stripe (only used for full variant) */
  showColorNote?: boolean;
  /** Toggle the pulse animation (disabled when user prefers reduced motion) */
  animate?: boolean;
  /** Optional brand/neutral tone for the color-note stripe */
  tone?: "neutral" | "brand";
  /** Optional class for the color-note stripe (takes precedence over `tone`) */
  colorClass?: string;
  /** Additional class names for the outer wrapper */
  className?: string;
};

function Placeholder({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded bg-neutral-300 dark:bg-neutral-700 ${className}`}
    />
  );
}

/**
 * SkeletonCard
 * - Accessible: aria-hidden on parts + role=presentation on wrapper
 * - Reusable: accepts variant, bullets, toggles for sections
 * - Lightweight: no external deps for class merging
 */
export default function SkeletonCard({
  variant = "full",
  bullets,
  rows,
  showImage = true,
  showSources = true,
  showColorNote = true,
  animate = true,
  tone = "neutral",
  colorClass,
  className = "",
}: SkeletonCardProps) {
  // Respect reduced motion: disable animation by default if user prefers it
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const shouldAnimate = animate && !prefersReduced;

  // Resolve color stripe class: explicit colorClass wins, else tone mapping
  const resolvedColorClass =
    colorClass ||
    (tone === "brand"
      ? "bg-blue-200 dark:bg-blue-800"
      : "bg-neutral-200 dark:bg-neutral-700");

  const imageHeight = variant === "full" ? "h-40" : "h-24";
  const titleWidth = variant === "full" ? "w-3/4" : "w-2/3";
  const bulletWidth = variant === "full" ? "w-5/6" : "w-4/5";

  const blocks: Array<{ key: string; className: string }> = [];

  if (showImage) {
    blocks.push({ key: "image", className: `w-full ${imageHeight}` });
  }

  blocks.push({ key: "title", className: `h-6 ${titleWidth}` });

  const bulletCount = Math.max(
    0,
    rows ?? (bullets ?? (variant === "compact" ? 3 : 4))
  );
  for (let i = 0; i < bulletCount; i++) {
    blocks.push({ key: `bullet-${i}`, className: `h-4 ${bulletWidth}` });
  }

  // Only render "color-note" stripe for full variant
  if (variant === "full" && showColorNote) {
    blocks.push({ key: "color-note", className: `h-4 w-2/3 ${resolvedColorClass}` });
  }

  if (showSources) {
    // Slightly lighter to hint this is a link area
    blocks.push({
      key: "sources",
      className: "h-3 w-1/2 bg-neutral-200 dark:bg-neutral-600",
    });
  }

  return (
    <div
      role="presentation"
      aria-hidden="true"
      className={`border-b pb-4 ${shouldAnimate ? "motion-safe:animate-pulse motion-reduce:animate-none" : ""} space-y-2 ${className}`}
    >
      {blocks.map(({ key, className: cn }) => (
        <Placeholder key={key} className={cn} />
      ))}
    </div>
  );
}