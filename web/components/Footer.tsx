/** Disclaimer and sources on every page. */
export function Footer() {
  return (
    <footer className="page-x bg-surface">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-1.5 py-6 text-meta text-muted">
        <p className="text-ink">Fan project for the Night Shift Hackathon. Not affiliated with Valve, Deadlock Night Shift or Liquipedia.</p>
        <p>
          Match data: <a href="https://liquipedia.net/deadlock/">Liquipedia</a>, under <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>,
          corrected and worked into statistics by us. Player stats and ranks: <a href="https://deadlock-api.com/">Deadlock API</a>, not endorsed by Valve.
        </p>
        <p>Deadlock is a trademark of Valve Corporation. Hero art and rank badges by Valve, through the Deadlock API.</p>
        <p>Win chances are statistical estimates, not betting advice. Made by a BUas Applied Data Science &amp; AI student team.</p>
      </div>
    </footer>
  );
}
