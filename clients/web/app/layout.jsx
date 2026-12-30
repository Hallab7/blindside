import '@fontsource-variable/inter-tight/wght.css';
import './style.css';
import './home.css';
import './notebook.css';
import './player.css';
import SiteFrame from './site-frame';

export const metadata = {
  title: 'Blindside — Football decision training',
  description: 'Train football decisions with your own match footage.',
};

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <SiteFrame>{children}</SiteFrame>
      </body>
    </html>
  );
}
