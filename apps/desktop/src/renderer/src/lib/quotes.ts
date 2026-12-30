/** Napoleon's lines on the planning wall. */
export const IDLE_QUOTES = [
  'A plan is a battlefield drawn in advance.',
  'Take the hill on the calendar before the hill in life.',
  'Twelve months. Thirty-one columns. One empire.',
  'Write it on the wall and the wall will remember for you.',
  'An unplanned year is a retreat you did not notice.',
  'Victory belongs to the most persevering.',
  'Every milestone is a bridge at Lodi. Cross it.',
  'The Guard does not postpone. The Guard marches.',
  'Imagination rules the world; the calendar rules the imagination.',
  'A soldier without leave deserts. Plan your adventures.',
  'Ability is nothing without opportunity. Schedule the opportunity.',
  'Courage is like love; it must have a plan for nourishment.',
  'Take time to deliberate, but when the day comes, strike.',
  'One quarter at a time, Sire. Austerlitz was also one morning.',
  'Habits are the Old Guard: slow to form, impossible to break.',
  'The battlefield is a scene of constant chaos. The wall is not.',
  'Never interrupt your enemy while he is making a mistake. Never interrupt yourself while working.',
  'Glory is fleeting, but a conquered goal is forever.',
  'If you want a thing done well, write it on a post-it.',
  'In war as in planning, the moral is to the physical as three to one.',
];

export const QUIPS = {
  emptySlot: ['An empty slot, Sire? Even the Old Guard takes leave.', 'No adventure here. Moscow was also once just an idea.', 'Eight weeks without a campaign abroad? Unacceptable.'],
  slip: ['The Guard has seen it. Day zero, Sire.', 'A retreat is not a defeat. Re-form the line.', 'Noted in the dispatches. Tomorrow we hold.'],
  milestoneDone: ['A battle won. Onward.', 'The bridge is ours!', 'Lodi, Arcole, Rivoli, and now this.'],
  goalDone: ['A campaign won. The map changes.', 'Vive la conquête!', 'Strike it off the wall. The eagle flies.'],
  notToDo: ['Discipline is the soul of an army.', 'The things you refuse define the empire.', 'Hold the line.'],
  noHabits: ['No drills this quarter? Soldiers rust, Sire.', 'Pick one habit. The Guard was built one drill at a time.'],
} as const;

export function pick<T>(arr: readonly T[], seed = Math.floor(Math.random() * 1e6)): T {
  return arr[Math.abs(seed) % arr.length]!;
}
