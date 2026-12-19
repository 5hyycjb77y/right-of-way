// An absent rule is the original race, including its seeded variation.
export type BotPace="fast"|"steady";
export function isBotPace(value:unknown):value is BotPace{
 return value==="fast"||value==="steady";
}
