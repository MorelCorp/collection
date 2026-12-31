# Jardinage (`garden`): rules, sheet data and design

The spec of `garden`, a solo roll-and-write. The mechanics and numbers follow the solo mode of
*Three Sisters* (JF's call, for the balance: JF owns the printed game). The names, texts, drawings
and look are ours: never copy its art or wording, and never name it in the app. The rival is
**la voisine** ("Germaine"), who helps herself on your sheet.

Once released, the data below (ids, indexes, box order) is frozen: it is in the saves.

## Sheet data

**Garden**: 6 zones. Corn = 4 boxes, 3 pts when full. Each corn has one bean = 2 boxes, 1 pt when
full; it can only be planted when *its* corn has at least 2 boxes. The last box of any crop is its harvest.

Corn/bean pairs per zone 1..6: 3, 5, 4, 3, 5, 4 (24 in all).

Pumpkins form a closed ring of 12 (0 pts; goods at harvest). `link` is the perennial between a
pumpkin and the **next** one (the last links back to the first): harvesting both gives one action
on that perennial.

| # | zone | boxes | goods | link to next |
|---|---|---|---|---|
| 0 | 1 | 1 | 1 | hydrangea |
| 1 | 1 | 3 | 2 | crocus |
| 2 | 1 | 4 | 3 | daffodil |
| 3 | 6 | 3 | 2 | hyacinth |
| 4 | 6 | 4 | 3 | tulip |
| 5 | 5 | 2 | 1 | hydrangea |
| 6 | 4 | 1 | 1 | crocus |
| 7 | 4 | 3 | 3 | daffodil |
| 8 | 4 | 4 | 3 | iris |
| 9 | 3 | 3 | 2 | hyacinth |
| 10 | 3 | 2 | 1 | tulip |
| 11 | 2 | 4 | 3 | iris |

(Zones on the sheet: top row 1 2 3, bottom row 6 5 4.)

**Perennials** (6 boxes each, in order from the bottom; the 6th scores):

| id | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| tulip | fruit action | peach harvest: +2 goods | – | peach harvest: +3 goods (replaces +2) | – | 1 pt per harvested fruit, max 15 |
| hydrangea | apple | – | blackberry | raspberry | peach | 7 pts |
| iris | +1 compost | die ±1 free | – | die ±2 free (replaces ±1) | – | 12 pts |
| hyacinth | +2 goods | +2 goods | – | +2 goods | – | 10 pts |
| crocus | +2 compost | +1 compost | +1 compost | +2 compost | – | 6 pts |
| daffodil | shed | – | shed | shed | shed | 4 pts |

**Apiary**: main hive of 5 boxes: –, 1 fruit action, –, 2 fruit actions, –. When it is full, three branches open:
- wax (4): 2 pts + 2 goods; 2 pts + 4 goods; –; 5 pts + 4 goods
- honey (4): 5 pts; 5 pts; –; 8 pts
- split (4): 3 pts; plant in any zone; 3 fruit actions; 2 × (plant or water) in any zone

**Fruit** (left to right; ○ = harvest, □ = plain box):
- apple □○□○○○○○: 3 pts each
- peach □○□○□○□○: 0 pts, each gives a water action in any zone
- blackberry ○×7: 2 pts each
- raspberry ○×9: 3 goods each; the 3rd, 6th and 9th score 1, 2 and 3 pts

**Shed** (boxes; pts when complete; effect applies once complete, not to the box completing it):

| # | id | boxes | pts | effect |
|---|---|---|---|---|
| 0 | jars | 1 | 1 | blackberry harvest: +1 good |
| 1 | pantry | 2 | 3 | apple or peach harvest: +1 good |
| 2 | shovel | 2 | 1 | any time: 3 compost → 1 bonus action |
| 3 | bowl | 3 | – | end: 1/4/7/10 pts for 1/2/3/4 kinds of fruit harvested |
| 4 | barrel | 2 | 2 | after a rain event: water in any zone |
| 5 | casserole | 2 | – | end: 1 pt per 2 beans harvested (round down) |
| 6 | labels | 3 | 2 | each market visit: +1 perennial action |
| 7 | hivetool | 3 | 2 | crocus box filled: +1 apiary action |
| 8 | pitchfork | 1 | 1 | hydrangea box filled: +1 compost |
| 9 | trimmer | 3 | 6 | – |
| 10 | wheelbarrow | 2 | 3 | shed box filled: +1 good |
| 11 | mulch | 1 | 1 | a rondel action may be swapped for 1 perennial action |
| 12 | tractor | 6 | 18 | – |
| 13 | carving | 3 | – | end: 1 pt per pumpkin in the longest chain of harvested pumpkins on the ring |
| 14 | seeder | 4 | 2 | plant up to 3 crops instead of 2 |

**Goods track**: 120 boxes; every 5th is a star = 1 bonus action. **Compost**: 40 boxes ever
gained, the first one given at the start; gains past 40 are lost.

**Bonus action** = the next box anywhere in perennials, apiary, fruit or shed (never the garden).

**Market** (highest row reached): 0 goods: 1 compost · 4: 1 perennial + 1 compost · 20: 1 perennial + 1 fruit ·
35: 2 perennials + 1 compost · 50: 2 perennials + 1 fruit · 70: 2 perennials + 1 bonus.

**Rondel**, 7 spaces clockwise: 0 apiary or fruit (la voisine: apiary; her starting space) · 1 plant or water ·
2 shed A · 3 1 compost and 4 goods · 4 apiary or fruit (la voisine: fruit) · 5 shed B · 6 market.
For the player, 0 = 4 and 2 = 5.

**Round events** 1..8: shed, rain, market, rain, market, shed, market, rain.

## Flow

Round: roll 4 dice → group by value → lowest group on the pawn's space, next group on the next space
clockwise, etc. → pawn moves to the space after the last group. Four picks, then the event.

- Odd rounds: player (any die), voisine, player (**must** take the lowest left), voisine (last die).
- Even rounds: voisine, player (any die), voisine (lowest left), player (last die).
- Her first die of a round: one on space 0 if any, else the first die clockwise from it.
- **Player's die** = one garden action (plant or water in the die's zone) **and** the rondel action, in any order.
- Plant: fill the first box of up to 2 (seeder: 3) different unplanted crops of the zone. Water: +1 box to every planted, unfinished crop of the zone.
- Moving the zone: 1 compost per step, 6↔1 wraps, iris steps free. If the rondel action is plant/water, the zone chosen first holds for both (paid once).
- Extra actions earned are taken in any order; all are done (or skipped) before the next pick.
- Event for the player only. Shed: 1 shed action. Market: a market visit. Rain: water zones 1 to 6 in
  order, resolving what each zone earns before the next one; then the barrel.
- After round 8's event: final score.

**La voisine** does the garden action, then the rondel action, crossing off boxes the player then cannot use:
- Garden: 1 unplanted crop in the die's zone: pumpkins (tallest first), else corn, else beans. Nothing left: she passes.
  The printed game lets the player choose which corn/bean; we pick the best one for them: any
  corn (they are equal), and for beans first one whose corn is crossed off, else the least grown corn.
- Rondel 1: another crop the same way.
- Sheds: A = items 0–5, B = items 6–11 by die value; the whole item unless complete or already crossed (a started one is lost).
- 3: the next star of the goods track not reached and not crossed.
- 0, apiary by die: 1–2 honey, 3–4 wax, 5–6 split; 4, fruit: 1–2 apple, 3 peach, 4–5 blackberry, 6 raspberry. She crosses the
  last free harvest box of that row (honey and wax: not the plain box; split: any box).
- 6, perennial by die (tulip, hydrangea, iris, hyacinth, crocus, daffodil): its topmost free box.

**Score**: garden + perennials + apiary + fruit + shed.

## Screens

The rondel is called **la rondelle** in the app (JF's word). On a phone and a portrait tablet the
page has two views, *Dés* (the rondel in rows of 3, 3 and 1, each tile saying what la voisine would
cross off there) and *Feuille* (the tabs, full height). The page moves to the view where there is
something to do; a switch changes it at any time. A wide screen shows everything at once.

## Our readings of unclear points

- A crossed star is jumped over when goods are gained: the 4 goods fill 4 other boxes. The goods total
  is the number printed at the position reached, so jumped boxes count in it (JF plays it this way).
- A box with no free harvest box after it in its fruit or branch row cannot be filled (it would do nothing).
- Wheelbarrow, hive tool and pitchfork also work when the box is filled with a bonus action.
- A bean whose corn is crossed off can never be planted.
- Not included: the Weather expansion, multiplayer.
