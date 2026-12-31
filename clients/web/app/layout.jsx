import '@fontsource-variable/inter-tight/wght.css';
import './style.css';
import './home.css';
import './notebook.css';
import './player.css';
import SiteFrame from './site-frame';

const shareImage = {
  url: '/brand/blindside-share.png',
  width: 1200,
  height: 630,
  alt: 'Blindside wordmark beside a violet football pitch on black.',
};

export const metadata = {
  metadataBase: new URL(process.env.BLINDSIDE_ORIGIN || 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'blindside-six.vercel.app')),
  openGraph: { type: 'website', siteName: 'Blindside', images: [shareImage] },
  twitter: { card: 'summary_large_image', images: [shareImage] },
  title: 'Blindside — Football decision training',
  description: 'Train football decisions with your own match footage.',
};

export default function Layout({ children, modal }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <SiteFrame>{children}</SiteFrame>
        {modal}
      </body>
    </html>
  );
}
