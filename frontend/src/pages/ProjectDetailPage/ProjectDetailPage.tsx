import { useParams } from 'react-router';
import { ProjectDetail } from '@/features/dashboard/components/ProjectDetail';

/** BPA-131: a project on one page at /projects/:projectRef, for the leadership persona only (the route sits behind ModuleRoute subPage="project"). Thin: the feature component does the work. */
export function ProjectDetailPage() {
  const { projectRef = '' } = useParams();
  return <ProjectDetail projectRef={projectRef} />;
}
