import backpack from '../../data/photos/cut/backpack-navy.webp';
import bottle from '../../data/photos/cut/bottle.webp';
import calculator from '../../data/photos/cut/calculator.webp';
import charger from '../../data/photos/cut/charger.webp';
import headphones from '../../data/photos/cut/headphones.webp';
import keys from '../../data/photos/cut/keys.webp';
import notebook from '../../data/photos/cut/notebook.webp';
import scarf from '../../data/photos/cut/scarf.webp';
import sunglasses from '../../data/photos/cut/sunglasses.webp';
import umbrella from '../../data/photos/cut/umbrella.webp';
import wallet from '../../data/photos/cut/wallet.webp';
import watch from '../../data/photos/cut/watch.webp';

/** Kinds worth a picture, most often lost first. The names are the ones every campus starts with. */
export const PICTURED: [category: string, label: string, picture: string][] = [
  ['Headphones / Earbuds', 'Headphones', headphones], ['Water Bottle', 'Bottles', bottle], ['Backpack', 'Bags', backpack], ['Keys', 'Keys', keys],
  ['Wallet', 'Wallets', wallet], ['Clothing', 'Clothing', scarf], ['Umbrella', 'Umbrellas', umbrella], ['Glasses', 'Glasses', sunglasses],
  ['Charger / Cable', 'Chargers', charger], ['Jewelry / Watch', 'Watches', watch], ['Books / Notebooks', 'Notebooks', notebook], ['Calculator', 'Calculators', calculator],
];
