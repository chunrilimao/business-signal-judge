import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="site-header">
      <Link className="brand-mark" href="/" aria-label="Business Signal Judge home">
        <span>BS</span>
        <strong>Business Signal Judge</strong>
      </Link>
      <nav aria-label="Primary navigation">
        <Link href="/#how-it-works">How it works</Link>
        <Link href="/evaluation">Evaluation</Link>
        <Link href="/advanced">Advanced</Link>
      </nav>
    </header>
  );
}
