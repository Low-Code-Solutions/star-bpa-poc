import { createContext, useContext } from 'react';
import type { IconName } from '@/components/common/Icon';

/** The page head a task screen asks the My tasks page to draw (icon tile, title, line under it), as the prototype's task pages do (BPA-148, Ahsan, 14 Dec 2026). */
export type TaskHeader = { title: string; subtitle?: string; icon: IconName };

/** Null outside the My tasks page: the screen then draws its own head inside its sheet (a screen is also rendered alone in tests). */
export const TaskHeaderContext = createContext<((header: TaskHeader | null) => void) | null>(null);

export const useTaskHeaderSetter = () => useContext(TaskHeaderContext);
