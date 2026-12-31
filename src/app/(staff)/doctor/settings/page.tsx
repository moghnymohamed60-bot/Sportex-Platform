import { StaffSettings } from '@/components/staff/settings';
import { titled } from '@/lib/page';

export const generateMetadata = titled('staff.settings.title');

export default function SettingsPage() {
  return <StaffSettings role="DOCTOR" />;
}
