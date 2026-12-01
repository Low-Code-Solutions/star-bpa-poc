import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

/**
 * The side menu of a page with sections (BPA-131; docs/ui-prototype/02-Leadership-dashboard.html, the project detail: sub-items under "Projects" in the app menu). A page registers
 * its items with useSectionMenu; Sidebar draws them under Projects; pressing one scrolls to its section and highlights it; useScrollSpy moves the highlight as the user scrolls.
 * While a smooth scroll that a click started is running the scroll spy is ignored for 700 ms (the template's `__pdLock`), so the highlight does not flicker through the sections
 * it passes. Outside a provider every hook does nothing (isolated component tests).
 */
export type MenuSection = { id: string; label: string };

const LOCK_MS = 700;

type SectionMenu = {
  items: MenuSection[] | null;
  active: string | null;
  setItems: (items: MenuSection[] | null) => void;
  select: (id: string) => void;
  /** The scroll spy's report: ignored while a click's smooth scroll is running. */
  reportScroll: (id: string) => void;
};

const NONE: SectionMenu = { items: null, active: null, setItems: () => {}, select: () => {}, reportScroll: () => {} };
const SectionMenuContext = createContext<SectionMenu>(NONE);

export function SectionMenuProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<MenuSection[] | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const lockUntil = useRef(0);
  const select = useCallback((id: string) => {
    lockUntil.current = Date.now() + LOCK_MS;
    setActive(id);
    const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; // no smooth scrolling for a user who asked for less motion
    document.getElementById(id)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }, []);
  const reportScroll = useCallback((id: string) => {
    if (Date.now() >= lockUntil.current) {
      setActive(id);
    }
  }, []);
  const setMenu = useCallback((next: MenuSection[] | null) => {
    setItems(next);
    setActive(next && next.length > 0 ? next[0].id : null);
  }, []);
  const value = useMemo(
    () => ({ items, active, setItems: setMenu, select, reportScroll }),
    [items, active, setMenu, select, reportScroll],
  );
  return <SectionMenuContext.Provider value={value}>{children}</SectionMenuContext.Provider>;
}

export function useSectionMenuState(): SectionMenu {
  return useContext(SectionMenuContext);
}

/** Registers the page's items (null: none); cleared when the page unmounts. */
export function useSectionMenu(items: MenuSection[] | null) {
  const { setItems } = useContext(SectionMenuContext);
  const key = JSON.stringify(items);
  useLayoutEffect(() => {
    setItems(JSON.parse(key) as MenuSection[] | null);
    return () => setItems(null);
  }, [key, setItems]);
}

/**
 * Highlights the section nearest the top of the viewport: an IntersectionObserver over the section elements (a band at the top of the screen); of the sections in view, the first
 * in the order of `ids` wins. `ready` is false until the sections are on the page. Nothing happens where the browser has no IntersectionObserver.
 */
export function useScrollSpy(ids: string[], ready: boolean) {
  const { reportScroll } = useContext(SectionMenuContext);
  const key = JSON.stringify(ids);
  useEffect(() => {
    if (!ready || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const order = JSON.parse(key) as string[];
    const visible = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visible.set((entry.target as HTMLElement).id, entry.isIntersecting);
        }
        const top = order.find((id) => visible.get(id));
        if (top) {
          reportScroll(top);
        }
      },
      { rootMargin: '-10% 0px -80% 0px', threshold: 0 },
    );
    for (const id of order) {
      const el = document.getElementById(id);
      if (el) {
        observer.observe(el);
      }
    }
    return () => observer.disconnect();
  }, [key, ready, reportScroll]);
}
