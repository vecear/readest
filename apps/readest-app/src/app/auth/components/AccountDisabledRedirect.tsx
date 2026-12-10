'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Stands in for the sign-in and account pages while the Readest account is
 * turned off (`FORK_DISABLE_READEST_ACCOUNT`): a visit by URL or deep link
 * goes back to the library instead.
 */
export default function AccountDisabledRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/library');
  }, [router]);
  return null;
}
