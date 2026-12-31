import Home from '../page';
import DemoModal from './demo-modal';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Watch the demo | Blindside',
  description: 'Follow one football decision from match footage to the next practice session.',
  alternates: { canonical: '/demo' },
};

export default function DemoPage() {
  return (
    <>
      <Home />
      <DemoModal />
    </>
  );
}
