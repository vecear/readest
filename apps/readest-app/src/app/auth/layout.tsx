import { FORK_DISABLE_READEST_ACCOUNT } from '@/utils/fork';
import AccountDisabledRedirect from './components/AccountDisabledRedirect';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return FORK_DISABLE_READEST_ACCOUNT ? <AccountDisabledRedirect /> : <>{children}</>;
}
