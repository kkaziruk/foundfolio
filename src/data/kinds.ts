import backpack from './photos/cut/backpack-navy.webp';
import bottle from './photos/cut/bottle.webp';
import calculator from './photos/cut/calculator.webp';
import charger from './photos/cut/charger.webp';
import headphones from './photos/cut/headphones.webp';
import keys from './photos/cut/keys.webp';
import notebook from './photos/cut/notebook.webp';
import scarf from './photos/cut/scarf.webp';
import sunglasses from './photos/cut/sunglasses.webp';
import umbrella from './photos/cut/umbrella.webp';
import wallet from './photos/cut/wallet.webp';
import watch from './photos/cut/watch.webp';

/** Kinds worth a picture, most often lost first. The names are the ones every campus starts with. */
export const PICTURED: [category: string, label: string, picture: string][] = [
  ['Headphones / Earbuds', 'Headphones', headphones], ['Water Bottle', 'Bottles', bottle], ['Backpack', 'Bags', backpack], ['Keys', 'Keys', keys],
  ['Wallet', 'Wallets', wallet], ['Clothing', 'Clothing', scarf], ['Umbrella', 'Umbrellas', umbrella], ['Glasses', 'Glasses', sunglasses],
  ['Charger / Cable', 'Chargers', charger], ['Jewelry / Watch', 'Watches', watch], ['Books / Notebooks', 'Notebooks', notebook], ['Calculator', 'Calculators', calculator],
];
