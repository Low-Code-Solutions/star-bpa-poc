import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';

/**
 * The breadcrumb trail (BPA-126; docs/ui-prototype/03-Personas-all.html, the Breadcrumb rules): a page sets its base trail with useTrail, a task screen opened in place adds
 * its title as the tail (useTrailTail), and the page that opened it registers how to go back (useTrailBack), so pressing the item before the tail closes the task.
 * (the trail is set in a layout effect, so the breadcrumb is there in the same paint as the page)
 * "Dashboard" is always the first item and is not part of the base. Outside a TrailProvider every hook does nothing (isolated component tests).
 */
export type TrailItem = { label: string; to?: string };

type Trail = {
  base: TrailItem[];
  tail: string | null;
  backRef: MutableRefObject<(() => void) | null>;
  setBase: (items: TrailItem[]) => void;
  setTail: (label: string | null) => void;
};

const NONE: Trail = { base: [], tail: null, backRef: { current: null }, setBase: () => {}, setTail: () => {} };
const TrailContext = createContext<Trail>(NONE);

export function TrailProvider({ children }: { children: ReactNode }) {
  const [base, setBase] = useState<TrailItem[]>([]);
  const [tail, setTail] = useState<string | null>(null);
  const backRef = useRef<(() => void) | null>(null);
  const value = useMemo(() => ({ base, tail, backRef, setBase, setTail }), [base, tail]);
  return <TrailContext.Provider value={value}>{children}</TrailContext.Provider>;
}

export function useTrailState(): Trail {
  return useContext(TrailContext);
}

/** The page's base trail, e.g. [{ label: 'Time sheets', to: '/timesheets' }]. The last item is the current page. Cleared when the page unmounts. */
export function useTrail(items: TrailItem[]) {
  const { setBase } = useContext(TrailContext);
  const key = JSON.stringify(items);
  useLayoutEffect(() => {
    setBase(JSON.parse(key) as TrailItem[]);
    return () => setBase([]);
  }, [key, setBase]);
}

/** The title of what is open in place (a task screen); null when nothing is. */
export function useTrailTail(label: string | null) {
  const { setTail } = useContext(TrailContext);
  useLayoutEffect(() => {
    setTail(label);
    return () => setTail(null);
  }, [label, setTail]);
}

/** How to leave what is open in place: the item before the tail calls it instead of navigating. null when nothing is open. */
export function useTrailBack(back: (() => void) | null) {
  const { backRef } = useContext(TrailContext);
  useLayoutEffect(() => {
    backRef.current = back;
    return () => {
      backRef.current = null;
    };
  }, [back, backRef]);
}
