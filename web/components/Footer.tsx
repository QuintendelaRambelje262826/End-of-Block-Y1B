/** Disclaimer and sources on every page (build brief, section 13). */
export function Footer() {
  return (
    <footer className="page-x bg-surface">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-1.5 py-6 text-meta text-muted">
        <p className="text-ink">Fan project for the DLNS hackathon. Not affiliated with Valve or SLMN.GG.</p>
        <p>
          Deadlock is a trademark of Valve Corporation. Hero art and rank badges by Valve, via the Deadlock API (
          <a href="https://deadlock-api.com/" className="text-ink">
            deadlock-api.com
          </a>
          , not endorsed by Valve).
        </p>
        <p>
          Match history: DLNS on SLMN.GG (
          <a href="https://dlns.slmn.gg/" className="text-ink">
            dlns.slmn.gg
          </a>
          ). Win chances are statistical estimates, not betting advice.
        </p>
        <p>Made by a BUas Applied Data Science &amp; AI student team.</p>
      </div>
    </footer>
  );
}
