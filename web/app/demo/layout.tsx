import { AppProviders } from '../../components/app-context';
import { Shell } from '../../components/shell';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppProviders><Shell>{children}</Shell></AppProviders>;
}
