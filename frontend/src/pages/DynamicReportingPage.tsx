import { PageHeader } from '@/src/components/ui';
import { CustomReportBuilder } from '@/src/components/reporting/CustomReportBuilder';

export default function DynamicReportingPage() {
  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        eyebrow="Business intelligence"
        title="Dynamic Reporting"
        description="Switch between order rows and equipment-type totals with separate rough and summary inventory counts."
      />

      <CustomReportBuilder />
    </div>
  );
}
