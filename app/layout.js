import './globals.css';
import Sidebar from '@/components/Sidebar';

export const metadata = {
  title: 'Universal FortiSIEM AI Parser Studio',
  description: 'Generate FortiSIEM custom parser XML from any raw log sample.',
  referrer: 'no-referrer',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="flex-1 min-w-0 lg:ml-64">{children}</main>
        </div>
      </body>
    </html>
  );
}
