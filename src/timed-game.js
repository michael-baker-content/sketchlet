export const ROUND_MINUTES = 5;
export const ROUND_MS = ROUND_MINUTES * 60 * 1000;
// Explicitly authored expansions keep every stage drawable and grammatically coherent.
export const TIMED_PROMPTS = [
  ['a frog', 'a frog riding a bicycle', 'a frog riding a bicycle in a thunderstorm'],
  ['a robot', 'a robot baking a cake', 'a tiny robot baking an enormous cake'],
  ['a dragon', 'a dragon watering flowers', 'a sleepy dragon watering flowers on the moon'],
  ['a penguin', 'a penguin conducting an orchestra', 'a penguin conducting an underwater orchestra'],
  ['a dinosaur', 'a dinosaur flying a kite', 'a dinosaur flying a kite on a windy beach'],
  ['a cat', 'a cat steering a ship', 'a cat steering a ship through a sea of jelly'],
  ['a snail', 'a snail delivering a letter', 'a snail delivering a letter during a snowstorm'],
  ['an octopus', 'an octopus playing the drums', 'a glamorous octopus playing the drums in space'],
  ['a bear', 'a bear balancing teacups', 'a bear balancing teacups on a tightrope'],
  ['a ghost', 'a ghost shopping for shoes', 'a shy ghost shopping for shoes at a crowded market'],
  ['a rabbit', 'a rabbit painting a portrait', 'a rabbit painting a portrait of an invisible king'],
  ['a turtle', 'a turtle climbing a mountain', 'a turtle climbing a mountain made of ice cream'],
  ['a wizard', 'a wizard washing dishes', 'a wizard washing dishes in a floating kitchen'],
  ['a fox', 'a fox reading a book', 'a fox reading a glowing book in a dark forest'],
];
// These conditions also insert adjectives into earlier words, rather than
// simply appending a phrase. Keep their short card labels explicitly authored.
const CARD_TWISTS = new Map([
  ['a tiny robot baking an enormous cake', 'tiny, with an enormous cake'],
  ['a sleepy dragon watering flowers on the moon', 'sleepy, on the moon'],
  ['a penguin conducting an underwater orchestra', 'underwater'],
  ['a glamorous octopus playing the drums in space', 'glamorous, in space'],
  ['a shy ghost shopping for shoes at a crowded market', 'shy, at a crowded market'],
  ['a fox reading a glowing book in a dark forest', 'a glowing book, in a dark forest'],
]);
export function timedCardCaptions(prompts) {
  const added = (previous,current) => current.startsWith(previous + ' ') ? current.slice(previous.length).trim() : current;
  return [
    prompts[0] + '...',
    added(prompts[0],prompts[1]) + '...',
    CARD_TWISTS.get(prompts[2]) || added(prompts[1],prompts[2]),
  ];
}
export function timedPrompts(day) {
  const date = new Date(`${day}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== day) throw new Error('invalid prompt date');
  const index = Math.floor(date.getTime() / 86400000);
  return [...TIMED_PROMPTS[((index % TIMED_PROMPTS.length) + TIMED_PROMPTS.length) % TIMED_PROMPTS.length]];
}
export function remainingTime(remaining, startedAt, now) {
  return Math.max(0, Math.min(ROUND_MS, remaining - Math.max(0, now - startedAt)));
}
export function clockLabel(ms) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
