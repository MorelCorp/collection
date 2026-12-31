// Dés brillants: the help sheet, one text per sheet (the common rules of the sheet, then
// its zones). `&nbsp;` is the French no-break space.

const SHEETS_INTRO = `<p>Trois feuilles&nbsp;: <b>Joyaux</b>, <b>Cristaux</b> et <b>Trésors</b>. Le bouton à côté de «&nbsp;Nouvelle partie&nbsp;» change de feuille&nbsp;; chaque feuille garde sa partie et son record.</p>`;

const DICE = `<h3>Les dés</h3>
  <p>Rubis, Saphir, Émeraude, Ambre et Améthyste ne cochent que leur zone. Le <b>Diamant</b> (blanc) joue n’importe quelle couleur.</p>`;

const END = `<h3>Fin de partie</h3>
  <p>Total = Rubis + Saphir + Émeraude + Ambre + Améthyste + <b>bijoux&nbsp;× la plus petite des cinq zones</b> (jamais moins que 0).</p>
  <p>La partie est enregistrée après chaque action.</p>`;

const JOYAUX = `<p>Six manches. Lancez six dés, prenez-en un, cochez-le sur la feuille, et laissez les bonus s’enchaîner. Visez le plus gros total.</p>
  ${DICE}
  <h3>Une manche</h3>
  <ul>
    <li><b>Bonus de manche</b>&nbsp;: relance (1 et 3), +1 (2), une case X ou un 6 (4), rien (5 et 6).</li>
    <li><b>Trois choix</b>&nbsp;: touchez un dé (les cases possibles s’allument), puis la case. Les dés <b>plus petits</b> que le dé pris vont au plateau. Les autres sont relancés. Si aucun dé ne convient, Passer laisse la place vide et relance les dés.</li>
    <li><b>Plateau</b>&nbsp;: ensuite, les six dés sont relancés. Les trois plus petits forment le plateau, les trois autres sont «&nbsp;Autres&nbsp;». Prenez un dé du plateau&nbsp;; un dé «&nbsp;Autres&nbsp;» seulement si aucun dé du plateau ne convient.</li>
    <li><b>Relancer</b>&nbsp;: avant de choisir, relance les dés restants.</li>
    <li><b>+1</b>&nbsp;: après votre tour et après le plateau, à <b>chaque</b> manche, reprenez un dé quelconque (chacun une fois). Touchez Terminer pour finir. Au maximum 7 relances et 7 +1 dans la partie&nbsp;: le surplus est perdu.</li>
  </ul>
  <h3>Les zones</h3>
  <ul>
    <li><b>Rubis</b>&nbsp;: cochez une case portant le chiffre du dé. Les ★ sont déjà cochées. Colonne complète&nbsp;: 10, 14, 16 ou 20 points. Ligne complète&nbsp;: bonus. Diagonale&nbsp;: +1.</li>
    <li><b>Saphir</b>&nbsp;: la somme du dé Saphir et du Diamant (toujours les deux), de 2 à 12. Points selon les cases cochées&nbsp;: 1, 2, 4, 7, 11, 16, 22, 29, 37, 46, 56.</li>
    <li><b>Émeraude</b>&nbsp;: de gauche à droite, le dé doit valoir au moins le seuil de la case. Points&nbsp;: 1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66.</li>
    <li><b>Ambre</b>&nbsp;: écrivez la valeur du dé. Les cases ×2 et ×3 multiplient. Points&nbsp;: la somme.</li>
    <li><b>Améthyste</b>&nbsp;: la valeur doit être plus grande que la précédente, sauf après un 6. Points&nbsp;: la somme.</li>
  </ul>
  <h3>Bonus</h3>
  <ul>
    <li>↻ relance, +1, ◆ bijou.</li>
    <li>«&nbsp;?&nbsp;» de couleur&nbsp;: une case de cette zone, au choix, sans tenir compte du dé. Vous pouvez l’ignorer. ✕ vert&nbsp;: la prochaine case Émeraude.</li>
    <li>Chiffre de couleur&nbsp;: cette valeur s’écrit dans la case suivante de la zone.</li>
    <li>Les bonus s’enchaînent. Un bonus sans case libre est perdu.</li>
  </ul>
  ${END}`;

// Rules shared by Cristaux and Trésors.
const COMMON = `${DICE}
  <h3>Une manche</h3>
  <ul>
    <li><b>Trois choix</b>&nbsp;: touchez un dé, puis une case allumée. Les dés <b>plus petits</b> vont au plateau, les autres sont relancés.</li>
    <li><b>Passer</b> est toujours permis&nbsp;: la place reste vide et les dés sont relancés. Quand un dé peut être marqué, touchez deux fois pour confirmer.</li>
    <li><b>Plateau</b>&nbsp;: les six dés sont relancés. Les trois plus petits forment le plateau, les trois autres sont «&nbsp;Autres&nbsp;». Prenez un dé du plateau&nbsp;; un dé «&nbsp;Autres&nbsp;» seulement si aucun dé du plateau ne se marque sans dépenser d’action.</li>
    <li><b>Relancer</b>&nbsp;: avant de choisir, relance les dés restants.</li>
    <li><b>+1</b>&nbsp;: après votre tour et après le plateau, à <b>chaque</b> manche, reprenez un dé quelconque (chacun une fois par fenêtre). Terminer ferme la fenêtre.</li>
  </ul>
  <h3>Cases et bonus</h3>
  <ul>
    <li>Une case <b>pointillée</b> (ou marquée d’un point doré) coûte une action&nbsp;: rien n’est dépensé sans que vous le choisissiez.</li>
    <li>↻ relance, +1, ◆ bijou. «&nbsp;?&nbsp;» de couleur&nbsp;: une case de cette zone, comme avec un dé de la valeur de votre choix. «&nbsp;?&nbsp;» multicolore&nbsp;: n’importe quelle zone. Vous pouvez ignorer un bonus. Les bonus s’enchaînent.</li>
  </ul>`;

const CRISTAUX = `<p>Six manches. Visez le plus gros total.</p>
  ${COMMON}
  <h3>Actions de Cristaux</h3>
  <ul>
    <li>Bonus de manche&nbsp;: relance (1), +1 (2), Chiffre (3), une case au choix (4).</li>
    <li><b>Chiffre (#)</b>&nbsp;: utilisez un dé comme s’il montrait le chiffre gagné (3, 4, 5, 6, puis trois libres). Un seul par dé.</li>
    <li>Maximum 7 par action. La 7e relance donne un ◆, le 7e Chiffre un bonus Améthyste, le 7e +1 un bonus Rubis.</li>
  </ul>
  <h3>Les zones</h3>
  <ul>
    <li><b>Ambre</b>&nbsp;: le choix n&nbsp;marque sa valeur à la rangée n. Un dé du plateau marque la case <b>ombrée</b> de sa valeur. Deux cases l’une sur l’autre&nbsp;: bonus entre elles. Points par rangée selon les cases&nbsp;: 2, 6, 12, 20, 30, 42.</li>
    <li><b>Émeraude</b>&nbsp;: cochez une case du chiffre du dé, puis une de plus pour chaque autre dé de la même valeur dans le groupe (choix ou plateau). Les cases à coin doré donnent les bonus de rangée et de colonne. Points par rangée&nbsp;: 1, 3, 6, 10, 15, 21.</li>
    <li><b>Saphir</b>&nbsp;: somme Saphir + Diamant. À gauche du 7, on descend d’un à la fois&nbsp;; à droite, on monte d’un. Un 7 peut suivre tout autre nombre et recommence. Points&nbsp;: la dernière case de chaque côté (3, 6, 9, 13, 17, 22) et 4 par 2, 3, 4, 10, 11 ou 12.</li>
    <li><b>Rubis</b>&nbsp;: de gauche à droite, une case du chiffre du dé&nbsp;; les cases sautées sont perdues. Points selon le nombre&nbsp;: 2, 5, 9, 14, 20, 27, 35, 44, 54, 65, 77, 90.</li>
    <li><b>Améthyste</b>&nbsp;: dans l’ordre. Écrivez la moitié (arrondie vers le haut) <b>avec</b> le bonus, ou la valeur multipliée <b>sans</b> bonus. La première case prend la moitié. Points&nbsp;: la somme.</li>
  </ul>
  ${END}`;

const TRESORS = `<p>Six manches. Visez le plus gros total.</p>
  ${COMMON}
  <h3>Actions de Trésors</h3>
  <ul>
    <li>Bonus de manche&nbsp;: relance (1), +1 (2), Polir (3), une case au choix (4).</li>
    <li><b>Polir (±)</b>&nbsp;: un dé du <b>plateau</b> change de 1 par Polir dépensé (de 1 à 6). Pour le Saphir, chacun des deux dés (Saphir, Diamant) qui est au plateau peut être poli.</li>
    <li>Maximum&nbsp;: 7 relances, 7 +1, 9 Polir. La 7e relance donne un bonus Améthyste.</li>
  </ul>
  <h3>Les zones</h3>
  <ul>
    <li><b>Rubis</b>&nbsp;: des régions. Un dé au moins égal à la taille de la région la coche au complet. La première touche la colonne de gauche, les suivantes une région cochée. Points par colonne pleine. Les trois teintes (claire, rayée, pointillée) complètes donnent chacune un ◆.</li>
    <li><b>Ambre</b>&nbsp;: trois rangées de gauche à droite. La première monte strictement (↗). La deuxième (−) enlève sa somme, la troisième (+) l’ajoute. Une colonne complète rapporte en plus.</li>
    <li><b>Saphir</b>&nbsp;: la rangée est le dé Saphir, la colonne le Diamant. Deux cases dans une rangée&nbsp;: bonus&nbsp;; dans la diagonale ↘&nbsp;: relance&nbsp;; dans une colonne ou la diagonale ↙&nbsp;: points.</li>
    <li><b>Émeraude</b>&nbsp;: la ligne du haut et celle du bas se remplissent de gauche à droite. La moitié du bas donne le bonus. Une case complète vaut la somme, doublée dès la 4e.</li>
    <li><b>Améthyste</b>&nbsp;: dans l’ordre. 2&nbsp;: +2 points&nbsp;; 3&nbsp;: un second 3 à la case suivante&nbsp;; 4&nbsp;: +4&nbsp;; 5&nbsp;: le bonus de la case&nbsp;; 6&nbsp;: le bonus et +3. Points&nbsp;: la dernière case remplie (nombre affiché) et les extras.</li>
  </ul>
  ${END}`;

export const HELP = {
  joyaux: SHEETS_INTRO + JOYAUX,
  cristaux: SHEETS_INTRO + CRISTAUX,
  tresors: SHEETS_INTRO + TRESORS,
};
