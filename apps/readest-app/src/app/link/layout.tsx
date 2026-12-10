import { FORK_DISABLE_READEST_ACCOUNT } from '@/utils/fork';
import AccountDisabledRedirect from '@/app/auth/components/AccountDisabledRedirect';

// Approving a reader's sign-in code needs the Readest account.
export default function LinkLayout({ children }: { children: React.ReactNode }) {
  return FORK_DISABLE_READEST_ACCOUNT ? <AccountDisabledRedirect /> : <>{children}</>;
}
