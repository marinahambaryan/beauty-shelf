export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

/** The latest time a person sent a product to be considered for the catalogue. */
export type Submission = {
  status: SubmissionStatus;
  /** Why it wasn't added, written by whoever reviewed it. */
  reviewNote: string | null;
};

/** Whether a product added manually can be sent now: never sent, or sent and not added. */
export const canSend = (submission: Submission | null) =>
  submission === null || submission.status === 'rejected';

/** Where a product you added stands with the catalogue, in a word or two (D56). */
export function catalogueStatusLabel(submission: Submission | null): string {
  if (submission === null) return 'Only you';
  return { pending: 'In review', approved: 'In the catalogue', rejected: 'Not added' }[submission.status];
}
