/** A claim tag whose cut-outs make an F. It takes the color of the text around it. */
export function Mark({ className = 'h-9 w-auto' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 36" className={className} fill="currentColor" fillRule="evenodd" role="img" aria-label="FoundFolio">
      <path d="M7 0h14l7 7v26a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V7zM14 4a2.6 2.6 0 1 0 0 5.200a2.600 2.600 0 1 0 0-5.200zM7 13.500v17h4.600v-6.300h7.200v-4.100h-7.200v-2.400H21v-4.200z" />
    </svg>
  );
}

export function Wordmark({ className = 'text-xl' }: { className?: string }) {
  return <span className={`inline-flex items-center gap-2.5 font-display font-extrabold tracking-tight ${className}`}><Mark className="h-[1.6em] w-auto" />FoundFolio</span>;
}
