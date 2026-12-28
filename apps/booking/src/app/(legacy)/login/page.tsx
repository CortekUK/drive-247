import { redirect } from 'next/navigation';

/** The sign-in email links to /login on every site. This older site signs in from a window on its home page. */
export default function LoginPage() {
  redirect('/?auth=login');
}
