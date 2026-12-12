/** Lowercase and strip diacritics, so "cokolada" matches "čokolada". */
export const fold = (s: string) =>
  s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/\p{Diacritic}/gu, '');

/** Emojis offered for an item (instead of a photo). */
export const FOOD_EMOJIS = [
  '🥛', '🧀', '🧈', '🥚', '🍞', '🥖', '🥐', '🥨', '🥞', '🍗', '🥩', '🥓', '🌭', '🍔', '🍕', '🍝',
  '🍚', '🍜', '🥣', '🥫', '🐟', '🍤', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍒',
  '🍑', '🍍', '🥝', '🥑', '🍅', '🥒', '🫑', '🌶️', '🥕', '🥔', '🧅', '🧄', '🥦', '🥬', '🌽', '🍄',
  '🫘', '🥜', '🌰', '🫒', '🧂', '🍯', '🍫', '🍪', '🍰', '🍨', '🍬', '🍿', '☕', '🍵', '🧃', '🥤',
  '💧', '🍺', '🍷', '🥃', '🍼', '🫙', '🧊', '📦',
];

/** Emojis offered for a custom category. */
export const CATEGORY_EMOJIS = [
  '🏷️', '📦', '🧊', '❄️', '🥫', '🍷', '🍺', '🧃', '🍞', '🥕', '🍎', '🧀', '🥩', '🍫', '🧂', '🌿',
  '🍼', '💊', '🧴', '🧹', '🧺', '🧻', '🐶', '🐱', '🏠', '🚗', '🎁', '⭐',
];

/**
 * Word stems (already folded: lowercase, no diacritics) → emoji. The first rule whose stem starts any word of the
 * name wins, so more specific rules come first. A stem ending in `$` must match a whole word ("sol$" matches "sol",
 * not "solo"); a stem with a space is matched against the whole name.
 */
const RULES: [string[], string][] = [
  [['bijeli luk', 'cesnjak', 'garlic'], '🧄'],
  [['cokolad', 'nutell', 'kakao', 'milka$', 'chocolate', 'cocoa'], '🍫'],
  [['mlijek', 'jogurt', 'kefir', 'vrhnj', 'acidofil', 'milk$', 'yogurt', 'yoghurt', 'cream$'], '🥛'],
  [['sir$', 'sira$', 'sirn', 'mozzarel', 'gaud', 'parmez', 'cheese'], '🧀'],
  [['maslac', 'putar', 'margarin', 'butter'], '🧈'],
  [['jaj', 'egg'], '🥚'],
  [['baget', 'baguette'], '🥖'],
  [['kroasan', 'croissant', 'kifl'], '🥐'],
  [['kruh', 'pecivo', 'struc', 'zemlick', 'tost', 'bread', 'toast'], '🍞'],
  [['palacink', 'pancake'], '🥞'],
  [['piletin', 'pilec', 'pile', 'batak', 'krilc', 'puret', 'chicken', 'turkey'], '🍗'],
  [['slanin', 'spek', 'prsut', 'sunk', 'bacon', 'ham$'], '🥓'],
  [['hrenovk', 'kobasic', 'cevap', 'sausage', 'hot dog'], '🌭'],
  [['meso', 'junet', 'govedin', 'svinjet', 'odrez', 'snicl', 'mljeven', 'janjet', 'teletin', 'beef', 'pork', 'meat', 'steak'], '🥩'],
  [['hamburger', 'pljeskavic', 'burger'], '🍔'],
  [['pizz'], '🍕'],
  [['tjestenin', 'spaget', 'makaron', 'pasta', 'njok', 'lazanj', 'fusil', 'penne'], '🍝'],
  [['riz', 'rice'], '🍚'],
  [['juh', 'temeljac', 'soup', 'noodle'], '🍜'],
  [['zitaric', 'zoben', 'musli', 'pahuljic', 'cornflakes', 'cereal', 'oats$'], '🥣'],
  [['konzerv', 'pastet', 'kecap', 'umak', 'senf', 'ajvar', 'pelat', 'ketchup', 'sauce'], '🥫'],
  [['riba', 'tun', 'losos', 'oslic', 'sardin', 'skus', 'bakalar', 'fish', 'salmon', 'tuna'], '🐟'],
  [['skamp', 'kozic', 'shrimp', 'prawn'], '🍤'],
  [['jabuk', 'apple'], '🍎'],
  [['krusk', 'pear'], '🍐'],
  [['naranc', 'mandarin', 'orange'], '🍊'],
  [['limun', 'lemon', 'limet'], '🍋'],
  [['banan'], '🍌'],
  [['lubenic', 'dinj', 'watermelon', 'melon'], '🍉'],
  [['grozd', 'grape'], '🍇'],
  [['jagod', 'strawberr'], '🍓'],
  [['borovnic', 'blueberr'], '🫐'],
  [['tresnj', 'visnj', 'cherr'], '🍒'],
  [['breskv', 'marelic', 'nektarin', 'peach', 'apricot'], '🍑'],
  [['ananas', 'pineapple'], '🍍'],
  [['kivi', 'kiwi'], '🥝'],
  [['avokad', 'avocado'], '🥑'],
  [['rajcic', 'pomidor', 'paradajz', 'tomat'], '🍅'],
  [['krastav', 'kornison', 'tikvic', 'cucumber', 'zucchini'], '🥒'],
  [['cili', 'chili', 'feferon'], '🌶️'],
  [['paprik', 'pepper'], '🫑'],
  [['mrkv', 'carrot'], '🥕'],
  [['krumpir', 'pomfrit', 'cips', 'potato', 'fries', 'chips'], '🥔'],
  [['luk', 'onion'], '🧅'],
  [['brokul', 'karfiol', 'cvjetac', 'broccoli', 'cauliflower'], '🥦'],
  [['salat', 'kupus', 'blitv', 'spinat', 'rukol', 'kelj', 'lettuce', 'cabbage', 'spinach'], '🥬'],
  [['kukuruz', 'corn'], '🌽'],
  [['gljiv', 'sampinjon', 'vrganj', 'mushroom'], '🍄'],
  [['grah', 'slanut', 'leca$', 'lece$', 'mahun', 'grasak', 'beans', 'lentil', 'peas$'], '🫘'],
  [['kikiriki', 'orah', 'orasi', 'ljesnjak', 'badem', 'indijsk', 'peanut', 'nuts$', 'almond'], '🥜'],
  [['kesten', 'chestnut'], '🌰'],
  [['ulje', 'maslin', 'oil', 'olive'], '🫒'],
  [['keks', 'biskvit', 'napolitank', 'cookie', 'biscuit'], '🍪'],
  [['sol$', 'soli$', 'papar', 'zacin', 'vegeta', 'salt$', 'spice'], '🧂'],
  [['med$', 'meda$', 'dzem', 'marmelad', 'pekmez', 'honey', 'jam$'], '🍯'],
  [['tort', 'kolac', 'muffin', 'cake'], '🍰'],
  [['sladoled', 'ice cream'], '🍨'],
  [['bombon', 'gumen', 'lizalic', 'candy', 'sweets'], '🍬'],
  [['kokic', 'popcorn'], '🍿'],
  [['kava', 'kave', 'coffee', 'espresso'], '☕'],
  [['caj', 'tea$'], '🍵'],
  [['sok', 'cedevit', 'juice'], '🧃'],
  [['cola', 'coca', 'fanta', 'sprite', 'gazirani', 'soda'], '🥤'],
  [['voda', 'mineral', 'jamnic', 'water'], '💧'],
  [['pivo', 'piva', 'beer'], '🍺'],
  [['vino', 'prosek', 'wine'], '🍷'],
  [['rakij', 'travaric', 'sljivovic', 'whisk', 'vodk', 'liker', 'gin$', 'rum$'], '🥃'],
  [['adaptiran', 'formula'], '🍼'],
  [['led$', 'ice$'], '🧊'],
];

/** Suggests an emoji for a product name, or '' if nothing fits. */
export function suggestEmoji(name: string): string {
  const folded = fold(name).trim();
  if (!folded) return '';
  const words = folded.split(/[^a-z0-9]+/).filter(Boolean);
  for (const [stems, emoji] of RULES) {
    for (const stem of stems) {
      const hit = stem.includes(' ')
        ? folded.includes(stem)
        : stem.endsWith('$')
          ? words.includes(stem.slice(0, -1))
          : words.some((w) => w.startsWith(stem));
      if (hit) return emoji;
    }
  }
  return '';
}
