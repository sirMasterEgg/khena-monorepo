/** `1 slide` / `3 slides`: jamak hanya untuk n selain 1. */
export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
