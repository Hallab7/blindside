import Invitation from './invitation';
export default function Page() {
  return (
    <main id="main" className="narrow">
      <h1>Session invitation</h1>
      <p className="lede">
        Accept with the email address the organizer invited. Your personal notebook stays private.
      </p>
      <Invitation />
    </main>
  );
}
