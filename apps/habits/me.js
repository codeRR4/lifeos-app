// The starting point for a new person, copied over apps/habits/me.js in a shared copy. They set their own plan inside Habits.
export const ME = {
  ask: true,
  goal: 75, kg: null, target: null,
  marks: [21],
  // From Sunday. Push, Pull and Legs take their moves from PROGRAM. Days closed before a plan is saved are judged by this week, so do not change it once people use the app.
  week: [
    { name: 'Rest', two: '', moves: ['No training today', 'An easy walk is fine'] },
    { name: 'Push', two: '45 min outdoor walk' },
    { name: 'Run', two: '', moves: ['Talking pace, building to 45 min', 'Run-walk is fine'] },
    { name: 'Pull', two: '45 min outdoor walk' },
    { name: 'Run', two: '', moves: ['Talking pace, building to 45 min', 'Run-walk is fine'] },
    { name: 'Legs', two: '45 min outdoor walk' },
    { name: 'Sport', two: '', moves: ['A game, a class, a swim or a long walk', 'Pick something you look forward to'] },
  ],
  start: null,
  chains: [],
  why: {
    social: ['I say I am too tired, and stay home.', 'I say yes, and I have the energy to enjoy it.'],
    confidence: ['I know I stopped, and I have to explain it to myself.', 'I did the thing I said I would do, every day to the end. Nobody can hand me that or take it away.'],
    sport: ['I start from the beginning again, with the same first week.', 'I am stronger than on day one, and I have the numbers to show it.'],
  },
  rewards: { 21: 'Something small you will use every week', 75: 'Something you have wanted for a long time' },
  sides: { social: 'Around people', confidence: 'In your own head', sport: 'In training' },
  quit: ['If I quit', 'If you quit'],
  letter: 'You wanted this when you wrote it. Here is what I want you to remember.',
  food: day => `About ${day.p} g protein and ${day.kcal.toLocaleString('en-AU')} kcal`,
  lunch: 'Lunch',
  next: 'Keep what worked: your sessions, your meals, your pages. Decide what an ordinary week looks like now, and hold that.',
  backup: 'Use this to keep your own copy, or to bring one back.',
  say: {
    before: 'Practise now so day one isn’t a shock.',
    late: 'Close it tonight. Tomorrow has its own list.',
    first: 'Day one is the easy one. The work is coming back tomorrow.',
    near: 'You have been here before.',
    past: 'Finish what you started.',
    finished: goal => `${goal} days, every task. You set a standard and you met it. Now keep it.`,
  },
};
