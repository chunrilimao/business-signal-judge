export function SiteHeader() {
  return (
    <header className="site-header">
      <a className="brand-mark" href="/" aria-label="Business Signal Judge home">
        <span>BS</span>
        <strong>Business Signal Judge</strong>
      </a>
      <nav aria-label="Primary navigation">
        <a href="/#how-it-works">How it works</a>
        <a href="/evaluation">Evaluation</a>
        <a href="/advanced">Advanced</a>
      </nav>
    </header>
  );
}
