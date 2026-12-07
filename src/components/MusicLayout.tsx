import { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface MusicLayoutProps {
  children: ReactNode;
  player: ReactNode;
  tabBar?: ReactNode;
  header?: ReactNode;
  hidePlayer?: boolean;
  className?: string;
  isTab?: boolean;
}

export function MusicLayout({
  children,
  player,
  tabBar,
  header,
  hidePlayer,
  className,
  isTab = true,
}: MusicLayoutProps) {
  // 桌面端不渲染 Tab Bar，据此判断布局形态
  const isDesktop = !tabBar;

  return (
    <div
      className={cn(
        "relative flex flex-col flex-1 min-w-0 h-dvh overflow-hidden bg-background",
        // tab 页的顶部内边距由 --tab-bar-top-offset 独占（max(44px, 安全区)）。
        // 不能与 pt-safe 并列：两者都在 utilities layer、特异性相同，
        // 后出现的 .pt-safe 会覆盖前面的任意值类，导致 44px 兜底失效
        isDesktop ? "pt-0" : isTab ? "pt-[var(--tab-bar-top-offset)]" : "pt-safe",
        className
      )}
    >
      {/* Header */}
      {header && <div className="shrink-0 px-5 pb-3">{header}</div>}

      {/* Main Content */}
      <div className="flex-1 min-h-0 relative">
        <div className={cn("h-full overflow-auto scrollbar-hide")}>
          {children}
        </div>
        {/* Desktop: floating bottom player (absolute to enable backdrop-blur over content) */}
        {!hidePlayer && isDesktop && (
          <div className="absolute bottom-2 left-2 right-2 z-50">
            <div className="rounded-2xl bg-background/40 backdrop-blur-xl border border-white/[0.08] shadow-lg overflow-hidden">
              {player}
            </div>
          </div>
        )}
      </div>

      {/* Now Playing Bar (mobile) */}
      {!hidePlayer && !isDesktop && (
        <div
          className={cn(
            "flex-none z-50 absolute left-0 right-0 transition-all duration-300",
            isTab ? "bottom-(--now-playing-safe-height)" : "bottom-0"
          )}
        >
          {player}
        </div>
      )}

      {/* Tab Bar (mobile only) */}
      {isTab && tabBar && <div className="flex-none z-40">{tabBar}</div>}
    </div>
  );
}
