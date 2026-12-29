import Link from 'next/link';
import { notFound } from 'next/navigation';
import Report from './report';
import { BadgeCheck } from 'lucide-react';

const pages = {
  'how-it-works': {
    title: 'From film to field',
    intro: 'Train the decision that happens just before the ball arrives.',
    sections: [
      [
        'Film a permitted session',
        'Use a stable camera with a clear view of the pitch. Confirm permission with adult participants and the venue. Record sound only when permitted.',
      ],
      [
        'Find a decision',
        'Mark the run-up, freeze before the outcome and write a question with neutral choices. A single angle works. For two cameras, identify common events and check the timing before using the second view.',
      ],
      [
        'Try the cue on the pitch',
        'Commit your first response, review the outcome and write one thing to try. After training, record whether you had an opportunity.',
      ],
    ],
  },
  coaches: {
    title: 'Coach a private film session',
    intro: 'Give each player a decision to make before you explain what you saw.',
    sections: [
      [
        'Invite your squad',
        'Create a team, invite the individual adults and assign their season and playing positions. A camera contributor has separate filming terms.',
      ],
      [
        'Publish a decision',
        'Choose a permitted range and name the recipients. Reserve the clip for unseen practice before publishing. Each new version keeps its own response history.',
      ],
      [
        'Discuss the first read',
        'Players choose whether to share their response. Add a time-linked comment after reveal and use field notes to plan the next exercise.',
      ],
    ],
  },
  download: {
    title: 'Use Blindside',
    intro: 'Open the web notebook in a browser connected to your Blindside service.',
    sections: [
      [
        'iPhone and iPad',
        'The native projects target iOS and iPadOS 17 or later. Development and verification builds are available from source. Public store and TestFlight distribution are pending.',
      ],
      [
        'Android',
        'The native project targets Android 10 and later. A verification APK can be built from source. Public Play distribution is pending.',
      ],
    ],
  },
  privacy: {
    title: 'Privacy and footage',
    intro:
      'Footage starts in a private session. You choose the range, audience and purpose when you share it.',
    sections: [
      [
        'Filming permissions',
        'The host records the participant and venue permissions. Contributors can withdraw a submitted camera angle. A withdrawn angle becomes unavailable for further review.',
      ],
      [
        'Practice and connected services',
        'Sharing an answer with a coach is optional. Cue memory expires after 30 days. A personal offline rehearsal expires after 72 hours. Transcription sends a selected recording only after you approve the transfer.',
      ],
      [
        'Request removal',
        'Use Support to identify the session or contribution and explain your request. Include a reply address if you would like follow-up.',
      ],
    ],
  },
  terms: {
    title: 'Participation terms',
    intro: 'Use Blindside for private adult football training.',
    sections: [
      [
        'Before recording',
        'Get permission from participants and the venue. Only grant the specific audience, time range, audio and purpose that you can authorize.',
      ],
      [
        'When reviewing',
        'Keep shared material within its permitted use. Ask the organizer about disputed footage or send a withdrawal request through Support.',
      ],
      [
        'Feedback',
        'Describe the football decision respectfully. Players can keep personal notes private and decline an assignment.',
      ],
    ],
  },
  accessibility: {
    title: 'Accessible practice',
    intro: 'Study film at your own pace and enter your reasoning as text.',
    sections: [
      [
        'Keyboard and playback',
        'Use Tab to reach controls. The studio offers playback controls, a textual choice list, confidence entry and a written reflection.',
      ],
      [
        'Alternatives',
        'Use a single camera when the second view is unclear. Type a reflection when recording audio is impractical. Each field log allows “no opportunity” and “unsure”.',
      ],
      [
        'Tell us what got in the way',
        'Choose Accessibility on the support form and include the screen, device and action you were trying to complete.',
      ],
    ],
  },
  support: {
    title: 'Help and reporting',
    intro: 'Send a support request or report footage, even if you do not have a Blindside account.',
    sections: [],
  },
};
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(pages).map((guide) => ({ guide }));
}
export async function generateMetadata({ params }) {
  const { guide } = await params;
  return { title: (pages[guide]?.title ?? 'Guide') + ' · Blindside' };
}
export default async function Guide({ params }) {
  const { guide } = await params,
    p = pages[guide];
  if (!p) notFound();
  return (
    <main id="main" className="guide-page">
      <header className="guide-hero">
        <p className="section-label">
          <BadgeCheck size={17} />
          {['privacy', 'terms', 'accessibility', 'support'].includes(guide)
            ? 'Support and policies'
            : 'Football notebook'}
        </p>
        <h1>{p.title}</h1>
        <p className="lead">{p.intro}</p>
      </header>
      <div className={'guide-content shell' + (guide === 'support' ? ' report' : '')}>
        {p.sections.map(([title, copy]) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{copy}</p>
          </section>
        ))}
        {guide === 'support' ? <Report /> : <Link href="/support">Get help</Link>}
      </div>
    </main>
  );
}
