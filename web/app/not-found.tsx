import Link from "next/link";

export default function NotFound() {
  return (
    <section aria-labelledby="nf-h" className="section-x-sm flex flex-col gap-3 rounded bg-surface py-6">
      <h1 id="nf-h" className="text-number font-bold leading-tight">
        Page not found
      </h1>
      <p>
        This page does not exist. Go to the <Link href="/">Predict page</Link>.
      </p>
    </section>
  );
}
