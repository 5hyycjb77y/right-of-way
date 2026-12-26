import assert from "node:assert/strict";
import {Presses,driveKey} from "../works-xl/drive-input";
import {Key} from "../works-xl/track";

const keys=new Presses<string>();
for(const [letter,arrow,bit] of [["KeyW","ArrowUp",Key.Gas],["KeyS","ArrowDown",Key.Brake],
 ["KeyA","ArrowLeft",Key.Left],["KeyD","ArrowRight",Key.Right]] as const){
 assert.equal(driveKey[letter],bit);assert.equal(driveKey[arrow],bit);
 keys.down(letter,driveKey[letter]);keys.down(arrow,driveKey[arrow]);
 assert.equal(keys.sample(),bit);
 keys.up(letter);assert.equal(keys.sample(),bit);
 keys.up(arrow);assert.equal(keys.sample(),0);
}
const pad=new Presses<number>();
pad.down(1,Key.Fire);pad.up(1);pad.cancel(1);
assert.equal(pad.sample(),Key.Fire);assert.equal(pad.sample(),0);
pad.down(1,Key.Fire);pad.cancel(1);assert.equal(pad.sample(),0);
pad.down(1,Key.Gas);pad.down(2,Key.Left);
assert.equal(pad.sample(),Key.Gas|Key.Left);
pad.down(1,Key.Brake);pad.down(2,Key.Right);
assert.equal(pad.sample(),Key.Brake|Key.Right);
pad.down(2,0);assert.equal(pad.sample(),Key.Brake);
pad.clear();pad.up(1);assert.equal(pad.sample(),0);
pad.tap(Key.Pickup);assert.equal(pad.sample(),Key.Pickup);assert.equal(pad.sample(),0);
console.log("All four alias pairs, one-tick presses, cancel, two thumbs, slide, neutral and clear passed.");
