import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ORB_AVATAR_PALETTES,
  resolveMemberInitials,
  resolveOrbPalette,
} from './avatarPalette';

test('defines all 6 distinct Mochi-family orb gradient palettes', () => {
  const keys = ORB_AVATAR_PALETTES.map((p) => p.key);
  assert.deepEqual(keys, ['sage', 'teal', 'amber', 'lilac', 'sky', 'coral']);
});

test('assigns distinct palettes to every member in Goa Trip Gang and Flat 302', () => {
  const goaMembers = [
    { id: 'mem_maya', name: 'Maya (You)' },
    { id: 'mem_aarav', name: 'Aarav' },
    { id: 'mem_ananya', name: 'Ananya' },
    { id: 'mem_rohan', name: 'Rohan' },
  ];
  const goaKeys = new Set(goaMembers.map((m) => resolveOrbPalette(m).key));
  assert.equal(goaKeys.size, goaMembers.length);

  const flatMembers = [
    { id: 'mem_maya', name: 'Maya (You)' },
    { id: 'mem_priya', name: 'Priya' },
    { id: 'mem_kabir', name: 'Kabir' },
  ];
  const flatKeys = new Set(flatMembers.map((m) => resolveOrbPalette(m).key));
  assert.equal(flatKeys.size, flatMembers.length);
});

test('resolves stable palette independent of list position for arbitrary custom members', () => {
  const custom = { id: 'mem_zara', name: 'Zara Khan' };
  const first = resolveOrbPalette(custom);
  const second = resolveOrbPalette(custom);
  assert.equal(first.key, second.key);
  assert.equal(first.from, second.from);
  assert.equal(first.to, second.to);
});

test('formats member initials cleanly from initials or fallback name', () => {
  assert.equal(resolveMemberInitials({ name: 'Maya (You)', initials: 'ML' }), 'ML');
  assert.equal(resolveMemberInitials({ name: 'Rohan Verma' }), 'RV');
  assert.equal(resolveMemberInitials({ name: 'Ananya (You)' }), 'AN');
});
