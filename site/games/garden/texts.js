// Jardinage: the French words of the page.

import * as D from './data.js';
import { icon } from './art.js';

export const PERENNIAL_NAMES = {
  tulip: 'Tulipe', hydrangea: 'Hortensia', iris: 'Iris', hyacinth: 'Jacinthe', crocus: 'Crocus', daffodil: 'Jonquille',
};
export const FRUIT_NAMES = { apple: 'Pommes', peach: 'Pêches', blackberry: 'Mûres', raspberry: 'Framboises' };
export const BRANCH_NAMES = { hive: 'Ruche', wax: 'Cire', honey: 'Miel', split: 'Essaim' };

export const SHED = {
  jars: ['Pots Mason', 'Mûres\u00a0: +1 panier'],
  pantry: ['Garde-manger', 'Pomme, pêche\u00a0: +1 panier'],
  shovel: ['Pelle', '3 compost → 1 bonus'],
  bowl: ['Bol à fruits', 'Fin\u00a0: fruits variés'],
  barrel: ['Baril de pluie', 'Après la pluie\u00a0: arroser'],
  casserole: ['Cocotte', 'Fin\u00a0: 1 pt / 2 haricots'],
  labels: ['Étiquettes', 'Marché\u00a0: +1 vivace'],
  hivetool: ['Lève-cadre', 'Crocus\u00a0: +1 ruche'],
  pitchfork: ['Fourche', 'Hortensia\u00a0: +1 compost'],
  trimmer: ['Taille-bordure', 'Des points, c’est tout'],
  wheelbarrow: ['Brouette', 'Case cabanon\u00a0: +1 panier'],
  mulch: ['Paillis', 'Action de rondelle → vivace'],
  tractor: ['Tracteur', 'Le gros lot de points'],
  carving: ['Couteau à citrouille', 'Fin\u00a0: citrouilles voisines'],
  seeder: ['Semoir', 'Planter 3 cultures'],
};

const SHED_PTS = { bowl: '1 à 10 pts', casserole: 'pts fin', carving: 'pts fin' };
export const shedPts = (s) => SHED_PTS[s.id] ?? `${s.pts} pt${s.pts > 1 ? 's' : ''}`;

export const EVENT_NAMES = { shed: 'Cabanon', rain: 'Pluie', market: 'Marché' };

// The rondel, by kind of space: tile label (two short lines), full name, what the player gets.
export const RONDEL = {
  apiaryOrFruit: ['Ruche<br>Fruit', 'Ruche ou fruit', 'une case de la ruche ou d’un fruit', 'apiary'],
  plantwater: ['Planter<br>Arroser', 'Planter ou arroser', 'planter ou arroser dans la zone du dé', 'drop'],
  shed: ['Cabanon', 'Cabanon', 'une case du cabanon', 'shed'],
  compostGoods: ['Compost<br>+ 4', 'Compost + 4', '1 compost et 4 paniers', 'compost'],
  market: ['Marché', 'Marché', 'une visite au marché', 'market'],
};

/** What la voisine would cross off on rondel space `i`. */
export function herRondelText(i) {
  switch (D.RONDEL[i].her) {
    case 'apiary': return 'ruche selon le dé\u00a0: 1-2 miel, 3-4 cire, 5-6 essaim';
    case 'fruit': return 'fruit selon le dé\u00a0: 1-2 pommes, 3 pêches, 4-5 mûres, 6 framboises';
    case 'crop': return 'une deuxième culture dans la zone du dé';
    case 'star': return 'la prochaine étoile des paniers';
    case 'shedA':
    case 'shedB': {
      const from = D.RONDEL[i].her === 'shedA' ? 0 : 6;
      return `un objet selon le dé\u00a0: ${D.SHED.slice(from, from + 6).map((s, v) => `${v + 1} ${SHED[s.id][0]}`).join(', ')}`;
    }
    default: return `une vivace selon le dé\u00a0: ${D.PERENNIAL_IDS.map((id, v) => `${v + 1} ${PERENNIAL_NAMES[id]}`).join(', ')}`;
  }
}

/** The same for one die, in a word or two. */
export function herShort(i, v) {
  switch (D.RONDEL[i].her) {
    case 'apiary': return BRANCH_NAMES[D.HER_APIARY[v - 1]];
    case 'fruit': return FRUIT_NAMES[D.HER_FRUIT[v - 1]];
    case 'crop': return `2 cultures, zone ${v}`;
    case 'star': return 'Une étoile';
    case 'shedA': return SHED[D.SHED[v - 1].id][0];
    case 'shedB': return SHED[D.SHED[v + 5].id][0];
    default: return PERENNIAL_NAMES[D.PERENNIAL_IDS[v - 1]];
  }
}

export const EVENT_TEXT = {
  shed: 'une case du cabanon', rain: 'toutes les zones sont arrosées', market: 'une visite au marché',
};

/** A pending action: [short label, icon]. */
export function itemLabel(p) {
  switch (p.k) {
    case 'garden': return ['Jardin', 'corn'];
    case 'plantwater': return ['Planter ou arroser', 'drop'];
    case 'plantwaterAny': return ['Jardin, partout', 'drop'];
    case 'plant': return ['Planter', 'bean'];
    case 'water': return ['Arroser', 'drop'];
    case 'shed': return ['Cabanon', 'shed'];
    case 'apiary': return ['Ruche', 'apiary'];
    case 'fruit': return ['Fruit', 'apple'];
    case 'fruitRow': return [FRUIT_NAMES[p.row], p.row];
    case 'perennial': return ['Vivace', 'daffodil'];
    case 'perennialRow': return [PERENNIAL_NAMES[p.row], p.row];
    case 'apiaryOrFruit': return ['Ruche ou fruit', 'bee'];
    case 'bonus': return ['Bonus', 'star'];
    case 'compostGoods': return ['Compost + 4', 'compost'];
    default: return ['Marché', 'market'];
  }
}

// ---- What each box gives -----------------------------------------------------

const lab = (name, text = '') => `${name ? icon(name) : ''}<b>${text}</b>`;

/** Short label beside a perennial box: [html, words]. */
export function perennialGain(id, i) {
  const p = D.PERENNIALS[id];
  if (i === p.boxes.length - 1) {
    return p.perFruit
      ? [lab('', '1/fruit'), `1 point par fruit récolté (${p.perFruit} au plus)`]
      : [lab('', `${p.pts} pts`), `${p.pts} points`];
  }
  const e = p.boxes[i];
  if (!e) return ['', 'rien pour l’instant'];
  if (e.fruit) return [lab('apple', '+1'), 'une action fruit'];
  if (e.row) return [lab(e.row), `une case ${FRUIT_NAMES[e.row].toLowerCase()}`];
  if (e.shed) return [lab('shed', '+1'), 'une action cabanon'];
  if (e.compost) return [lab('compost', `+${e.compost}`), `${e.compost} compost`];
  if (e.goods) return [lab('basket', `+${e.goods}`), `${e.goods} paniers`];
  if (e.peachGoods) return [lab('peach', `+${e.peachGoods}`), `chaque récolte de pêches\u00a0: +${e.peachGoods} paniers`];
  return [lab('', `±${e.steps}`), `changer de zone de ${e.steps} sans compost`];
}

/** Label under a box of the apiary: [html, words]. */
export function apiaryGain(row, i) {
  const e = (row === 'hive' ? D.HIVE : D.BRANCHES[row])[i];
  if (!e) return ['', 'rien pour l’instant'];
  const html = [];
  const words = [];
  if (e.pts) { html.push(lab('', `${e.pts} pts`)); words.push(`${e.pts} points`); }
  if (e.goods) { html.push(lab('basket', `+${e.goods}`)); words.push(`${e.goods} paniers`); }
  if (e.fruit) { html.push(lab('apple', `+${e.fruit}`)); words.push(`${e.fruit} action${e.fruit > 1 ? 's' : ''} fruit`); }
  if (e.plant) { html.push(lab('bean', '+1')); words.push('planter dans une zone au choix'); }
  if (e.plantwater) { html.push(lab('drop', `+${e.plantwater}`)); words.push(`${e.plantwater} fois planter ou arroser partout`); }
  return [html.map((h) => `<span>${h}</span>`).join(''), words.join(' et ')];
}

/** Label under a fruit box: [html, words]. */
export function fruitGain(row, i) {
  const f = D.FRUIT[row];
  if (!f.harvest[i]) return ['', 'une case sans récolte'];
  const html = [];
  const words = [];
  if (f.pts) { html.push(lab('', `${f.pts} pts`)); words.push(`${f.pts} points`); }
  if (row === 'peach') { html.push(lab('drop', '+1')); words.push('arroser une zone au choix'); }
  if (f.goods) { html.push(lab('basket', `+${f.goods}`)); words.push(`${f.goods} paniers`); }
  if (f.bonusPts?.[i]) { html.push(lab('', `${f.bonusPts[i]} pt${f.bonusPts[i] > 1 ? 's' : ''}`)); words.push(`${f.bonusPts[i]} points`); }
  return [html.map((h) => `<span>${h}</span>`).join(''), words.join(' et ')];
}

/** What la voisine crossed, in words. */
export function herTarget(t) {
  if (!t) return null;
  switch (t.area) {
    case 'corn': return `un maïs (zone ${D.CORN_ZONE[t.i]})`;
    case 'beans': return `des haricots (zone ${D.CORN_ZONE[t.i]})`;
    case 'pumpkins': return `une citrouille (zone ${D.PUMPKINS[t.i].zone})`;
    case 'shed': return `l’objet «\u00a0${SHED[D.SHED[t.row].id][0]}\u00a0»`;
    case 'goods': return 'une étoile';
    case 'apiary': return { wax: 'de la cire', honey: 'du miel', split: 'un essaim' }[t.row] ?? 'de la ruche';
    case 'fruit': return { apple: 'des pommes', peach: 'des pêches', blackberry: 'des mûres', raspberry: 'des framboises' }[t.row];
    default: return { tulip: 'une tulipe', hydrangea: 'un hortensia', iris: 'un iris', hyacinth: 'une jacinthe', crocus: 'un crocus', daffodil: 'une jonquille' }[t.row];
  }
}

export const joinList = (list) =>
  list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} et ${list.at(-1)}`;

export const RANKS = [[100, 'Légende du potager'], [80, 'Maître jardinier'], [65, 'Fierté du quartier'],
  [50, 'Pouce vert'], [40, 'Pouce verdissant'], [-1e9, 'Pouce brun']];
export const rank = (pts) => RANKS.find(([min]) => pts >= min)[1];

export const HELP = `
<p><b>Le but.</b> Cocher le plus de cases possible sur votre feuille en 8 manches, avant que la voisine, Germaine, ne se serve.</p>
<p><b>Une manche.</b> Lancez les 4 dés&nbsp;: ils se placent sur la rondelle, à partir de la case de départ. Vous en prenez 2, la voisine 2, à tour de rôle (le deuxième dé des manches impaires doit être le plus petit qui reste). Chaque dé à vous donne <b>deux actions</b>, dans l’ordre que vous voulez&nbsp;: le jardin de la zone du dé, et la case de la rondelle. Vient ensuite l’événement de la manche (cabanon, pluie ou marché).</p>
<p><b>Le jardin.</b> Six zones. <i>Planter</i> commence jusqu’à 2 cultures différentes d’une zone; <i>arroser</i> ajoute une case à chaque culture plantée et non finie. Les haricots se plantent quand leur maïs a 2 cases. Changer de zone coûte 1 compost par pas (6 et 1 sont voisines). Récolter deux citrouilles voisines donne la fleur entre les deux.</p>
<p><b>La feuille.</b> Vivaces, ruche, fruits et cabanon se remplissent dans l’ordre; chaque case annonce ce qu’elle donne. Les cases rondes sont des récoltes. Chaque étoile des paniers donne une action bonus. La pelle change 3 compost en une action bonus.</p>
<p><b>La voisine.</b> Elle barre d’un X ce qu’elle prend&nbsp;: impossible ensuite de l’utiliser.</p>
<p><b>La fin.</b> Après la 8e manche, on compte les points du jardin, des vivaces, de la ruche, des fruits et du cabanon.</p>
<p><b>Les deux vues.</b> <i>Dés</i> montre la rondelle et ce que la voisine y barrerait; <i>Feuille</i> montre les cases à cocher. Le jeu passe de l’une à l’autre au bon moment, et vous pouvez changer quand vous voulez.</p>
<p><b>Commandes.</b> Touchez un dé, puis une case ou une zone qui clignote. «&nbsp;Annuler&nbsp;» revient en arrière jusqu’au dernier lancer de dés. Clavier&nbsp;: R lance les dés, U annule, D change de vue, 1 à 5 changent d’onglet, Échap ferme la zone.</p>`;
