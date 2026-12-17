export type JobLogChanges = Record<
  string,
  { from: string | null; to: string | null }
>;
