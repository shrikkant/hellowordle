import type { Metadata } from 'next';
import AdminDashboard from '../../components/AdminDashboard';

export const metadata: Metadata = {
  title: 'Admin | Wordbaazi',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <AdminDashboard />;
}
