import type { ReactNode } from 'react';
import { ErpCardActivityLog } from '@/src/components/ui/ErpCardActivityLog';

/** @deprecated Use ErpCardActivityLog with variant="success" */
export function ErpCompletionBanner({
  title,
  badge,
  detail,
  className,
}: {
  title: string;
  badge?: string;
  detail?: ReactNode;
  className?: string;
}) {
  return (
    <ErpCardActivityLog
      variant="milestone"
      title={title}
      badge={badge}
      detail={detail}
      className={className}
    />
  );
}
