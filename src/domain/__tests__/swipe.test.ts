import { undoUsedUp } from '../swipe';

describe('undoing Used up', () => {
  it('Undo clears the used-up date first, so the count goes down, then puts back what was there', () => {
    expect(undoUsedUp({ usageStatus: null, finishedAt: null, onList: false })).toEqual({
      first: { ownership_status: 'owned', finished_at: null },
      then: null,
    });
    expect(undoUsedUp({ usageStatus: 'using', finishedAt: '2026-05-01', onList: true })).toEqual({
      first: { ownership_status: 'owned', finished_at: null, usage_status: 'using' },
      then: { finished_at: '2026-05-01', on_list: true },
    });
  });
});
