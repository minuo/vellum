import { useMemo } from 'react';
import { ListTree } from 'lucide-react';
import { TocHeading } from '../types/workspace';

interface TableOfContentsProps {
  headings: TocHeading[];
  activeHeadingId: string | null;
  onSelectHeading: (id: string) => void;
  variant?: 'sidebar' | 'inline';
}

export function TableOfContents({
  headings,
  activeHeadingId,
  onSelectHeading,
  variant = 'sidebar',
}: TableOfContentsProps) {
  const minLevel = useMemo(() => {
    if (headings.length === 0) return 1;
    return Math.min(...headings.map((h) => h.level));
  }, [headings]);

  if (headings.length === 0) {
    return null;
  }

  return (
    <nav
      aria-label="Table of contents"
      className={
        variant === 'inline'
          ? 'mb-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#111621] p-4'
          : 'w-56 shrink-0'
      }
    >
      <div className="mb-2.5 flex items-center justify-between gap-2 px-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <ListTree className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
          <span>On this page</span>
        </span>
        <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
          {headings.length}
        </span>
      </div>

      <ul className="space-y-0.5 max-h-[65vh] overflow-y-auto pr-1">
        {headings.map((heading) => {
          const depth = Math.max(0, heading.level - minLevel);
          const isActive = heading.id === activeHeadingId;

          return (
            <li key={heading.id}>
              <button
                type="button"
                onClick={() => onSelectHeading(heading.id)}
                title={heading.text}
                style={{ paddingLeft: `${8 + depth * 12}px` }}
                className={`w-full text-left pr-2 py-1 rounded-md text-xs leading-snug truncate transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-950/50 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                {heading.text}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
