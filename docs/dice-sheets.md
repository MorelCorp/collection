# Dés brillants: the three sheets (Joyaux, Cristaux, Trésors)

The spec of the sheets of `dice`. **Joyaux** follows *That's Pretty Clever* (Ganz schön clever),
**Cristaux** follows *Clever Cubed* and **Trésors** follows *Clever 4Ever* (solo rules). The
mechanics, numbers, bonus positions and region map are those of the printed sheets (JF's call, for
the balance). The names, the gem colours and the look are ours: never copy their art or name them
in the app. Their colours: Joyaux: yellow = rubis, blue = saphir, green = emeraude, orange = ambre,
purple = amethyste; Cristaux: yellow = ambre, turquoise = emeraude, blue = saphir, brown =
rubis, pink = amethyste; Trésors: yellow = ambre, blue = saphir, grey = rubis, green = emeraude,
pink = amethyste. Fox = bijou, silver = polish.

Released sheet data is frozen: box indexes and region letters are in the saves.

## Common flow

Dice: 0 rubis, 1 saphir, 2 emeraude, 3 ambre, 4 amethyste, 5 diamant (wild).
6 rounds, each: round bonus → active turn (up to 3 picks) → `+1` window → solo tray turn →
`+1` window (**every** round) → next round.

- **Active pick:** take an available die into the next slot, mark. Lower available dice (real
  face, never the changed value) go to the tray; the others are rolled again.
- **Passing is always allowed** on Cristaux and Trésors; on Joyaux only when no die can be marked. Active: the slot stays empty (`null` in
  `slots`), no die moves, all available dice are rolled again for the next pick. The slot number
  still advances. After pick 3, or when no die is available, the turn ends and every die not in
  a slot goes to the tray.
- **Tray turn:** roll all six; the three lowest (ties: lower index) go to the tray, the other
  three fill imaginary slots 1–3 in ascending order (ties: lower index). Take one tray die. Only if
  no tray die can be marked *without spending an action*, an imaginary slot die may be taken
  instead (or a tray die with an action). Pass is allowed; a pass ends the pick.
- **`+1` window:** opens if a +1 is held; spend +1s on any of the 6 dice, each die once per window.
  A die keeps its place (its slot number, or the tray) for the zone rules. Pass closes it.
- **Actions** are counted as earned (`got`) and used. Each track has a cap; extra ones are
  lost. Earning the last one of a track gives the track's milestone bonus once.
- **Bonuses** queue in `pending` in the order earned. Reroll / +1 / num / polish / bijou apply at
  once. A zone bonus (`{type:'zone', zone}`) waits for the player: they mark that zone as if they
  had a die of any value 1–6 they choose. `{type:'any'}` = any zone. If nothing can be marked it is
  dropped; it can be skipped. Extra marks owed by the *current* mark (Émeraude families, the second
  3 of Améthyste) are resolved before the bonuses that mark earned.
- **Bijoux:** each scores the lowest zone, never less than 0.
- Dice are rolled as soon as a roll is due, so a reload never rerolls.

## Joyaux (`joyaux`)

Until v0.13.0 Joyaux had numbers of our own and a simpler flow; v0.14.0 replaced both (JF's call).

Round bonuses: 1 reroll, 2 plus, 3 reroll, 4 any (an X in Rubis, Saphir or the next Émeraude box, or a 6
in Ambre or Améthyste). Tracks: reroll cap 7, plus cap 7, no milestone. X in Rubis or Saphir: a free
box chosen by the player. X in Émeraude (next box, threshold ignored) and numbers in Ambre or
Améthyste (`{type:'write', zone, value}`) are applied without asking.

- **rubis** — 4×4: 3 6 5 ★ / 2 1 ★ 5 / 1 ★ 2 4 / ★ 3 4 6 (★ = marked from the start). Rows: saphir X, ambre 4,
  emeraude X, bijou. Full columns: 10, 14, 16, 20 points. Diagonal ↘: plus.
- **saphir** — sums of saphir + diamant (box = sum − 2): – 2 3 4 / 5 6 7 8 / 9 10 11 12. Rows: ambre 5, rubis X, bijou.
  Columns: reroll, emeraude X, amethyste 6, plus. Score by marks: 1, 2, 4, 7, 11, 16, 22, 29, 37, 46, 56.
- **emeraude** — 11 boxes in order, die ≥ 1 2 3 4 5 1 2 3 4 5 6. Score: 1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66.
  Box bonuses: 4 plus, 6 saphir X, 7 bijou, 9 amethyste 6, 10 reroll.
- **ambre** — 11 boxes in order, any value; ×2 on 4, 7, 9 and ×3 on 11. Score: the sum. Box bonuses: 3 reroll,
  5 rubis X, 6 plus, 8 bijou, 10 amethyste 6.
- **amethyste** — 11 boxes in order, rising except after a 6. Score: the sum. Box bonuses: 3 reroll, 4 saphir X,
  5 plus, 6 rubis X, 7 bijou, 8 reroll, 9 emeraude X, 10 ambre 6, 11 plus.

## Cristaux (`cristaux`)

Round bonuses: 1 reroll, 2 plus, 3 num, 4 any. Tracks: reroll cap 7 → bijou; num cap 7 → zone
amethyste; plus cap 7 → zone rubis.

**Num action ("Chiffre")**: the seven num actions are, in the order earned: 3, 4, 5, 6, any, any, any.
When taking a die (active, tray or +1), spend one held num action to use the die as if it showed
that value. Any held one can be used, not only the first. At most one per die. The die itself is
not turned.

- **ambre** — 3 rows × 6 (box = row*6 + value-1). Row score by marks: 2, 6, 12, 20, 30, 42 (each row
  apart). Shaded boxes: row 1: values 5, 6; row 2: 3, 4; row 3: 1, 2. A die in slot n marks its value in
  row n. A tray die marks its value in the shaded box of that value only. Zone bonus: any free box.
  Links (bonus when both boxes, one above the other, are marked), by value 1..6:
  rows 1–2: reroll, num, amethyste, plus, emeraude, bijou; rows 2–3: num, emeraude, saphir, rubis, ambre, plus.
- **emeraude** — 5 rows × 6 (box = row*6 + value-1). Row score by marks: 1, 3, 6, 10, 15, 21. Mark
  one free box of the value, plus one more for each *other* die of the same group with that
  real face (group: the slot dice placed so far, or the tray dice). The extra marks are optional. Zone
  bonus: exactly one free box. "Key" boxes, by row: r1 1–6; r2 1–5; r3 1–3; r4 1–2; r5 1. Row bonus when
  all the row's key boxes are marked: bijou, plus, rubis, emeraude, (r5: none). Column bonus when all
  the column's key boxes are marked, values 1..6: rubis, amethyste, ambre, num, saphir, reroll.
- **saphir** — a 7 in the centre, 6 boxes to the left (0..5, 0 next to the 7) and 6 to the right (6..11).
  Value = saphir + diamant (whichever was taken; a num action changes only the taken die; zone bonus:
  chosen 1–6 + the diamant's face). Fill outward, no gap: on the left a number must be the previous
  one − 1, on the right the previous one + 1 (the centre 7 is the first "previous"). A 7 may also
  follow any number other than 7 and restarts the run. Marks store the number.
  Score: last box filled on each side (3, 6, 9, 13, 17, 22) + 4 per 2, 3, 4, 10, 11, 12 written.
  Box bonus, outward: left –, num, ambre, –, amethyste, plus; right –, reroll, rubis, –, emeraude, bijou.
- **rubis** — 12 boxes: 1 5 3 4 2 6 4 5 2 1 6 3. Mark a box of the die's value anywhere right of the
  last mark; skipped boxes are lost. Zone bonus: any box right of the last mark. Score by marks: 2, 5,
  9, 14, 20, 27, 35, 44, 54, 65, 77, 90. Link bonus when both boxes are marked (0-based pairs): 0-1 num, 1-2
  amethyste, 3-4 reroll, 4-5 emeraude, 6-7 plus, 7-8 saphir, 9-10 ambre, 10-11 bijou.
- **amethyste** — 12 boxes in order. Box 1: half the value, rounded up. Boxes 2–12: either half
  rounded up **and** the bonus, or value × multiplier and no bonus. Score: the sum. Zone bonus: the player
  picks 1–6 (offer only 6, the best, plus half/multiplier). Multipliers 2..12: 1 2 2 1 2 2 1 3 2 2 3.
  Bonuses 2..12: reroll, saphir, plus, num, ambre, rubis, reroll, bijou, saphir, emeraude, any.

## Trésors (`tresors`)

Round bonuses: 1 reroll, 2 plus, 3 polish, 4 any. Tracks: reroll cap 7 → zone amethyste; plus cap
7 → none; polish cap 9 → none.

**Polish action ("Polir")**: when marking with a die lying in the **tray** (tray pick or +1; not slot
dice), change its value by ±1 per polish spent, staying in 1–6. For Saphir the diamant and the saphir
are both read: whichever of the two lies in the tray can be polished, even if the other one is
being taken, also in the active turn. The die itself is not turned.

- **ambre** — 3 rows × 5 (row*5 + column), each filled left to right with the value. Row 1: strictly
  rising, any start (stuck after a 6). Rows 2 and 3: any value. The player picks the row. Score: − sum
  of row 2, + sum of row 3, + column points for each full column: 10, 10, 15, 15, 20. May be negative.
  Bonuses row 1: –, polish, rubis, emeraude, bijou; row 2: reroll, amethyste, saphir, plus, ambre; row 3: none.
- **saphir** — 6×6 (row = saphir − 1, column = diamant − 1). Taking the saphir or the diamant marks that
  one box. Zone bonus: any free box. Second mark in a row gives its bonus: emeraude, amethyste, ambre, plus,
  rubis, bijou. Second mark on the diagonal ↘: reroll. Score: columns with ≥ 2 marks: 7, 8, 9, 10, 11, 12;
  diagonal ↙ with ≥ 2 marks: 6.
- **rubis** — 4 rows × 16 columns split in regions (box = region index, a = 0):

  ```
  acceeeeiikkmnnpp      shades a..q (0 white, 1 light, 2 dark):
  bccfffeiiikmnopp      2 1 0 2 1 2 1 0 0 2 1 0 2 1 0 2 1
  bbcggfhjjkklnoop
  bddgffhjjkllnoqp
  ```

  A die ≥ the region's size marks the whole region. The first region must touch column 1 (a or
  b), then each must share a side with a marked one. Zone bonus counts as a 6. Score: each full column: 1,
  2, 3, 4, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11. All regions of a shade: a bijou (3 in all). Cell bonuses (row, column from
  1): (1,1) polish, (4,1) reroll, (3,4) amethyste, (1,6) emeraude, (3,6) polish, (2,8) reroll, (4,8) plus,
  (3,10) polish, (4,12) ambre, (1,13) polish, (3,14) saphir, (4,15) polish, (2,16) emeraude.
- **emeraude** — 11 boxes, each with a top and a bottom half; each line fills left to right on its own.
  Target box = 0..10 top, 11..21 bottom. Only the bottom half gives the bonus: reroll, saphir, polish, ambre,
  rubis, plus, amethyste, saphir, ambre, bijou, plus. Score per box with both halves: the sum, ×2 from box 4.
  Zone bonus: value 6 (offer only 6), top or bottom.
- **amethyste** — 12 boxes in order, value written. 1: nothing; 2: +2 points at the end; 3: a 3 is also
  written in the next box (once, it does not chain); 4: +4 points; 5: the box's bonus; 6: the box's bonus and +3
  points. Score: last box filled (2, 4, 6, 9, 12, 15, 19, 23, 27, 32, 37, 42) + extras. Zone bonus: 1–6, all offered.
  Box bonuses: polish, –, emeraude, plus, reroll, –, rubis, bijou, –, saphir, –, ambre.

## Module API

`site/games/dice/engine.js` (flow) + `joyaux.js`, `cristaux.js`, `tresors.js` (data and zone rules). DOM-free,
pure (returns a new plain-JSON state, never mutates, throws on an illegal action), `rng` injected.

```
newGame(sheetId, rng)
targets(s, die)       -> every legal mark with that die: [{ zone, box, value, mode?, cost? }]
                         value: the number written/used; mode: 'half' | 'mult' (Cristaux amethyste);
                         cost: { num: value|'any' } or { polish: n }, absent when free (only offer the
                         cheapest cost for a same zone/box/value/mode; a printed num before an 'any')
pick(s, die, target, rng)   usePlusOne(s, die, target, rng)   reroll(s, rng)   pass(s, rng)
bonusTargets(s)   resolveBonus(s, target, rng)   skipBonus(s, rng)
score(s) -> { rubis, saphir, emeraude, ambre, amethyste, bijouCount, bijou, total }
isOver(s)   isValidState(s)   actions(s) -> [{ key, held, cap, got, values? }]
```

State: `sheetId, round, phase ('active'|'bonus'|'plusOne'|'tray'|'over'), after, stage, dice,
diceState, slots (die or null), plusUsed, marks, got: {reroll, plus, num|polish}, used: {...}, bijou,
pending`. `diceState` words: available, slot, tray.
