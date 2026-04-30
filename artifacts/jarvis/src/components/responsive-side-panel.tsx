import { ReactNode, useEffect, useState } from "react";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";

type Props = {
  /** Tailwind width class for the desktop sidebar (md+). Default `w-56`. */
  desktopWidth?: string;
  /** Drawer width on mobile. Default `w-72 max-w-[80vw]`. */
  drawerWidth?: string;
  /** Floating mobile toggle button label. */
  toggleLabel: string;
  /** Optional icon for the floating toggle. */
  toggleIcon?: ReactNode;
  /** Hidden screen-reader title for the drawer (Radix dialog a11y). */
  drawerTitle: string;
  /** Hidden screen-reader description for the drawer. */
  drawerDescription?: string;
  /**
   * Render-prop: receives `closeMobile()` so the consumer can dismiss the
   * drawer when the user picks an item (e.g. category, tab). Same children
   * are rendered inside the desktop aside (where `closeMobile` is a no-op).
   */
  children: (closeMobile: () => void) => ReactNode;
};

/**
 * Two-mode side panel:
 *  - Desktop (>=md): permanent left sidebar.
 *  - Mobile  (< md): hidden, opens as a left drawer via a floating toggle.
 *
 * Auto-closes the drawer when the viewport grows past the md breakpoint so
 * a leftover Radix overlay can't block the desktop layout.
 *
 * NOTE: the same `children(closeMobile)` is rendered into BOTH the desktop
 * <aside> and the mobile <Sheet> — so any state lives in two DOM instances.
 * Prefer fully controlled inputs (state hoisted to the parent page).
 * Uncontrolled inputs, refs, or local-only state inside the panel will not
 * be preserved across the mobile↔desktop boundary.
 */
export function ResponsiveSidePanel({
  desktopWidth = "w-56",
  drawerWidth = "w-72 max-w-[80vw]",
  toggleLabel,
  toggleIcon,
  drawerTitle,
  drawerDescription,
  children,
}: Props) {
  const [open, setOpen] = useState(false);
  const closeMobile = () => setOpen(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = (e: MediaQueryListEvent) => { if (e.matches) setOpen(false); };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className={`hidden md:flex ${desktopWidth} border-r border-border bg-black/40 flex-col flex-shrink-0 overflow-y-auto`}>
        {children(() => {})}
      </aside>

      {/* Mobile drawer */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="left"
          className={`${drawerWidth} p-0 border-r border-border bg-sidebar md:hidden`}
        >
          <SheetTitle className="sr-only">{drawerTitle}</SheetTitle>
          {drawerDescription && (
            <SheetDescription className="sr-only">{drawerDescription}</SheetDescription>
          )}
          <div className="w-full h-full overflow-y-auto pt-10">
            {children(closeMobile)}
          </div>
        </SheetContent>
      </Sheet>

      {/* Floating mobile toggle */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={toggleLabel}
        className="md:hidden fixed top-[88px] left-2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 border border-primary/40 bg-black/70 backdrop-blur-sm text-xs text-primary hover:bg-primary/10 transition-all hud-interactive"
      >
        {toggleIcon}
        <span className="tracking-widest">{toggleLabel}</span>
      </button>
    </>
  );
}
