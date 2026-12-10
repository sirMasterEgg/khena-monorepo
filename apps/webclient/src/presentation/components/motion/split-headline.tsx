export type SplitHeadlineProps = {
  text: string;
  delayMs?: number;
  className?: string;
};

/**
 * Headline dipecah per huruf, muncul satu per satu — bagian 1.6 issue.md.
 * Huruf individual `aria-hidden`, teks utuh disediakan lewat `sr-only` untuk
 * screen reader.
 */
export function SplitHeadline({ text, delayMs = 0, className }: SplitHeadlineProps) {
  const letters = Array.from(text).map((letter, position) => ({
    letter,
    position,
    id: `${position}-${letter}`,
  }));

  return (
    <span className={className}>
      <span aria-hidden="true">
        {letters.map(({ letter, position, id }) => (
          <span
            key={id}
            className="inline-block animate-reveal-up"
            style={{ animationDelay: `${delayMs + position * 30}ms` }}
          >
            {letter === " " ? " " : letter}
          </span>
        ))}
      </span>
      <span className="sr-only">{text}</span>
    </span>
  );
}
