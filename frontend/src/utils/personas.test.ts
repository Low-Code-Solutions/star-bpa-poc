import { describe, expect, it } from 'vitest';
import { personaOf } from './personas';

// BPA-122: the twelfth persona, leadership (GM / CFO). The display name, department and initials are ASSUMPTIONS (no source names them).
describe('personas', () => {
  it('BPA122_leadershipHasADisplayName', () => {
    expect(personaOf({ username: 'leadership', groups: ['leadership'] })).toEqual({
      name: 'Leadership',
      department: 'Leadership',
      initials: 'LD',
    });
  });
});
