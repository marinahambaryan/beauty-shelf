import { canSend, catalogueStatusLabel } from '../submissions';

describe('canSend', () => {
  it('allows a product that was never sent', () => {
    expect(canSend(null)).toBe(true);
  });

  it('allows sending again after a rejection', () => {
    expect(canSend({ status: 'rejected', reviewNote: 'Add the full name.' })).toBe(true);
  });

  it('waits while one is under review, and stops once it is in the catalogue', () => {
    expect(canSend({ status: 'pending', reviewNote: null })).toBe(false);
    expect(canSend({ status: 'approved', reviewNote: null })).toBe(false);
  });
});

describe('catalogueStatusLabel (D56)', () => {
  it('names each state in a word or two', () => {
    expect(catalogueStatusLabel(null)).toBe('Only you');
    expect(catalogueStatusLabel({ status: 'pending', reviewNote: null })).toBe('In review');
    expect(catalogueStatusLabel({ status: 'approved', reviewNote: null })).toBe('In the catalogue');
    expect(catalogueStatusLabel({ status: 'rejected', reviewNote: 'Duplicate' })).toBe('Not added');
  });
});
