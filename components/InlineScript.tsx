'use client';

/**
 * Runs `html` while the server HTML parses. When React renders it in the browser
 * (for example a notFound() inside a layout), the type becomes text/plain so it
 * is inert and React does not warn about rendering a script tag.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
