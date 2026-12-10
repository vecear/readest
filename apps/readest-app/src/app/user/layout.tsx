import { Metadata } from 'next';
import { FORK_DISABLE_READEST_ACCOUNT } from '@/utils/fork';
import AccountDisabledRedirect from '@/app/auth/components/AccountDisabledRedirect';

export const metadata: Metadata = {
  title: 'Account & Sign In',
  description:
    'Sign in to your Readest account or manage your subscription, cloud library storage, and account settings.',
};

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return FORK_DISABLE_READEST_ACCOUNT ? <AccountDisabledRedirect /> : <>{children}</>;
}
