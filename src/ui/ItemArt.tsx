import type { ReactNode } from 'react';

/**
 * A drawing of the item in its own colour, shown when there is no photo. Read
 * from the description: "Red folding umbrella" draws a red umbrella.
 */

interface Ink { main: string; dark: string; light: string }

const INKS: [RegExp, Ink][] = [
  [/\b(black|dark)\b/, { main: '#2C3646', dark: '#151D2A', light: '#6B7789' }],
  [/\b(navy|blue|teal)\b/, { main: '#2F6FD0', dark: '#1B4A94', light: '#8FB7F0' }],
  [/\b(red|maroon|burgundy)\b/, { main: '#CF3F3F', dark: '#8F2626', light: '#F09B95' }],
  [/\b(green|olive)\b/, { main: '#3C8C5A', dark: '#235C39', light: '#94CDA8' }],
  [/\b(yellow|gold)\b/, { main: '#E9B02C', dark: '#A87812', light: '#FADF96' }],
  [/\borange\b/, { main: '#E27A2C', dark: '#A65013', light: '#F8BE90' }],
  [/\b(purple|violet)\b/, { main: '#7C58B8', dark: '#523783', light: '#BDA5E3' }],
  [/\bpink\b/, { main: '#E07FA3', dark: '#A94C70', light: '#F8C5D6' }],
  [/\b(brown|tan|beige|tortoiseshell|leather)\b/, { main: '#93633C', dark: '#5F3D21', light: '#CFA47E' }],
  [/\b(white|cream)\b/, { main: '#F7F9FC', dark: '#98A5B8', light: '#FFFFFF' }],
  [/\b(gr[ae]y|silver)\b/, { main: '#97A3B4', dark: '#5F6C7F', light: '#D3DAE4' }],
];
const PLAIN: Ink = { main: '#7F9CC4', dark: '#4C6791', light: '#C5D5EB' };

function inkFor(description: string): Ink {
  const text = description.toLowerCase();
  const found = INKS.map(([pattern, ink]) => ({ ink, at: text.search(pattern) })).filter((f) => f.at >= 0);
  return found.sort((a, b) => a.at - b.at)[0]?.ink ?? PLAIN;
}

type Drawing = (ink: Ink) => ReactNode;

const headphones: Drawing = (c) => (
  <>
    <path d="M32 58V46a28 28 0 0 1 56 0v12" fill="none" stroke={c.dark} strokeWidth="6" />
    <rect x="24" y="50" width="16" height="26" rx="7" fill={c.main} />
    <rect x="80" y="50" width="16" height="26" rx="7" fill={c.main} />
    <rect x="37" y="53" width="6" height="20" rx="3" fill={c.light} />
    <rect x="77" y="53" width="6" height="20" rx="3" fill={c.light} />
  </>
);
const earbuds: Drawing = (c) => (
  <>
    <rect x="36" y="22" width="48" height="50" rx="16" fill={c.main} stroke={c.dark} strokeWidth="2.5" />
    <path d="M36 41h48" stroke={c.dark} strokeWidth="2.5" />
    <circle cx="60" cy="51" r="2.5" fill={c.dark} />
  </>
);
const backpack: Drawing = (c) => (
  <>
    <path d="M50 22a10 10 0 0 1 20 0" fill="none" stroke={c.dark} strokeWidth="5" />
    <path d="M34 42a26 22 0 0 1 52 0v30a6 6 0 0 1-6 6H40a6 6 0 0 1-6-6z" fill={c.main} />
    <path d="M42 54h36v18a4 4 0 0 1-4 4H46a4 4 0 0 1-4-4z" fill={c.dark} />
    <path d="M48 60h24" stroke={c.light} strokeWidth="3" strokeLinecap="round" />
    <path d="M46 40h28" stroke={c.dark} strokeWidth="3" strokeLinecap="round" />
  </>
);
const bottle: Drawing = (c) => (
  <>
    <rect x="50" y="10" width="20" height="12" rx="3" fill={c.dark} />
    <path d="M46 34c0-8 4-8 4-12h20c0 4 4 4 4 12v40a6 6 0 0 1-6 6H52a6 6 0 0 1-6-6z" fill={c.main} />
    <path d="M53 38v30" stroke={c.light} strokeWidth="4" strokeLinecap="round" />
    <path d="M46 72h28v2a6 6 0 0 1-6 6H52a6 6 0 0 1-6-6z" fill={c.dark} />
  </>
);
const umbrella: Drawing = (c) => (
  <>
    <path d="M60 16v52a7 7 0 0 0 14 0" fill="none" stroke={c.dark} strokeWidth="4" strokeLinecap="round" />
    <path d="M22 48a38 32 0 0 1 76 0q-9.500-7-19 0-9.500-7-19 0-9.500-7-19 0-9.500-7-19 0z" fill={c.main} />
    <path d="M60 16q-17 12-19 32M60 16q17 12 19 32" fill="none" stroke={c.dark} strokeWidth="2" />
  </>
);
const wallet: Drawing = (c) => (
  <>
    <rect x="28" y="28" width="60" height="42" rx="6" fill={c.dark} />
    <rect x="28" y="34" width="60" height="38" rx="6" fill={c.main} />
    <path d="M66 46h26v14H66a7 7 0 0 1 0-14z" fill={c.dark} />
    <circle cx="69" cy="53" r="3" fill={c.light} />
  </>
);
const keys: Drawing = (c) => (
  <>
    <circle cx="48" cy="32" r="14" fill="none" stroke={c.dark} strokeWidth="5" />
    <path d="M54 44l22 30M66 60l8-6M72 69l8-6" fill="none" stroke={c.main} strokeWidth="6" strokeLinecap="round" />
    <path d="M44 46l-6 32M40 64l8 2M38.500 73l8 2" fill="none" stroke={c.dark} strokeWidth="5" strokeLinecap="round" />
  </>
);
const phone: Drawing = (c) => (
  <>
    <rect x="42" y="12" width="36" height="66" rx="7" fill={c.main} stroke={c.dark} strokeWidth="2.5" />
    <rect x="47" y="17" width="13" height="18" rx="5" fill={c.dark} />
    <circle cx="53.500" cy="22" r="2.500" fill={c.light} />
    <circle cx="53.500" cy="30" r="2.500" fill={c.light} />
  </>
);
const laptop: Drawing = (c) => (
  <>
    <rect x="32" y="22" width="56" height="38" rx="4" fill={c.dark} />
    <rect x="36" y="26" width="48" height="30" rx="1.500" fill={c.light} />
    <path d="M24 62h72l-4 8H28z" fill={c.main} />
  </>
);
const tablet: Drawing = (c) => (
  <>
    <rect x="38" y="14" width="46" height="62" rx="6" fill={c.main} stroke={c.dark} strokeWidth="2.500" />
    <rect x="43" y="20" width="36" height="48" rx="2" fill={c.light} />
    <circle cx="61" cy="72" r="1.500" fill={c.dark} />
  </>
);
const glasses: Drawing = (c) => (
  <>
    <path d="M22 40l6-6M98 40l-6-6M54 46q6-6 12 0" fill="none" stroke={c.dark} strokeWidth="4" strokeLinecap="round" />
    <rect x="24" y="36" width="30" height="24" rx="11" fill="#fff" fillOpacity=".6" stroke={c.main} strokeWidth="5" />
    <rect x="66" y="36" width="30" height="24" rx="11" fill="#fff" fillOpacity=".6" stroke={c.main} strokeWidth="5" />
  </>
);
const jacket: Drawing = (c) => (
  <>
    <path d="M46 16l-20 12-6 40 13 3 4-22v29h46V49l4 22 13-3-6-40-20-12-14 9z" fill={c.main} />
    <path d="M46 16l14 9 14-9-6 16H52zM60 32v46" fill={c.dark} stroke={c.dark} strokeWidth="2" />
    <path d="M44 60h9M67 60h9" stroke={c.light} strokeWidth="3" strokeLinecap="round" />
  </>
);
const hat: Drawing = (c) => (
  <>
    <circle cx="60" cy="20" r="7" fill={c.light} />
    <path d="M34 60a26 34 0 0 1 52 0z" fill={c.main} />
    <rect x="30" y="56" width="60" height="16" rx="6" fill={c.dark} />
    <path d="M42 60v8M51 60v8M60 60v8M69 60v8M78 60v8" stroke={c.main} strokeWidth="2.500" />
  </>
);
const scarf: Drawing = (c) => (
  <>
    <path d="M64 42l10 34H58l-6-32z" fill={c.dark} />
    <path d="M50 42h17l-3 28H46z" fill={c.main} />
    <path d="M47 62h18" stroke={c.light} strokeWidth="4" />
    <path d="M48 71v7M53 71v7M58 71v7M63 71v7" stroke={c.main} strokeWidth="3" />
    <ellipse cx="60" cy="30" rx="25" ry="13" fill="none" stroke={c.main} strokeWidth="13" />
    <path d="M37 37q23 14 46 0" fill="none" stroke={c.dark} strokeWidth="2" />
  </>
);
const book: Drawing = (c) => (
  <>
    <rect x="36" y="14" width="50" height="64" rx="4" fill={c.dark} />
    <path d="M42 70h44v5H42z" fill="#fff" />
    <rect x="36" y="14" width="50" height="56" rx="4" fill={c.main} />
    <path d="M44 14v56" stroke={c.dark} strokeWidth="3" />
    <path d="M54 30h22M54 39h14" stroke={c.light} strokeWidth="4" strokeLinecap="round" />
  </>
);
const calculator: Drawing = (c) => (
  <>
    <rect x="40" y="10" width="40" height="70" rx="6" fill={c.main} />
    <rect x="45" y="16" width="30" height="18" rx="2" fill="#CFE0C8" />
    {[42, 52, 62, 72].map((y) => [50, 60, 70].map((x) => <rect key={`${x}${y}`} x={x - 3.5} y={y - 2.500} width="7" height="5" rx="1.500" fill={y === 42 ? c.light : c.dark} />))}
  </>
);
const card: Drawing = (c) => (
  <>
    <rect x="26" y="24" width="68" height="44" rx="6" fill="#fff" stroke={c.dark} strokeWidth="2.500" />
    <path d="M26 30a6 6 0 0 1 6-6h56a6 6 0 0 1 6 6v5H26z" fill={c.main} />
    <circle cx="42" cy="49" r="6" fill={c.light} />
    <path d="M32 64a10 8 0 0 1 20 0zM60 46h26M60 55h18" fill={c.light} stroke={c.light} strokeWidth="3" strokeLinecap="round" />
  </>
);
const charger: Drawing = (c) => (
  <>
    <path d="M50 40v26a10 10 0 0 0 20 0V34a9 9 0 0 1 18 0v34" fill="none" stroke={c.dark} strokeWidth="4" strokeLinecap="round" />
    <path d="M44 12v10M56 12v10" stroke={c.dark} strokeWidth="4" />
    <rect x="37" y="20" width="26" height="26" rx="6" fill={c.main} stroke={c.dark} strokeWidth="2" />
    <rect x="83" y="64" width="10" height="14" rx="2" fill={c.main} stroke={c.dark} strokeWidth="2" />
  </>
);
const watch: Drawing = (c) => (
  <>
    <path d="M51 10h18l3 20H48zM48 60h24l-3 20H51z" fill={c.dark} />
    <circle cx="60" cy="45" r="19" fill={c.main} />
    <circle cx="60" cy="45" r="14" fill="#fff" />
    <path d="M60 36v9l6 4" fill="none" stroke={c.dark} strokeWidth="3" strokeLinecap="round" />
  </>
);
const ring: Drawing = (c) => (
  <>
    <circle cx="60" cy="54" r="20" fill="none" stroke={c.main} strokeWidth="6" />
    <path d="M50 24h20l6 8-16 14-16-14z" fill={c.light} stroke={c.dark} strokeWidth="2" />
  </>
);
const parcel: Drawing = (c) => (
  <>
    <path d="M30 34l30-14 30 14v34L60 80 30 68z" fill={c.main} />
    <path d="M30 34l30 13 30-13M60 47v33" fill="none" stroke={c.dark} strokeWidth="2.500" />
    <path d="M30 34l30-14 30 14-30 13z" fill={c.light} />
    <path d="M45 27l30 13v9" fill="none" stroke={c.dark} strokeWidth="2.500" />
  </>
);

const DRAWINGS: [RegExp, Drawing][] = [
  [/airpod|earbud/, earbuds],
  [/charger|cable|cord|adapter|dongle/, charger],
  [/headphone|headset|earphone/, headphones],
  [/backpack|bag|purse|tote/, backpack],
  [/bottle|flask|stanley|tumbler|thermos|mug/, bottle],
  [/umbrella/, umbrella],
  [/\bwallet|billfold/, wallet],
  [/calculator|ti-8/, calculator],
  [/\bkeys?\b|\bfob\b/, keys],
  [/ipad|tablet/, tablet],
  [/laptop|macbook|computer/, laptop],
  [/phone/, phone],
  [/glasses/, glasses],
  [/scarf/, scarf],
  [/beanie|\bhat\b|\bcap\b/, hat],
  [/jacket|coat|hoodie|sweat|shirt|fleece|clothing|glove/, jacket],
  [/book|binder|planner|folder/, book],
  [/\bid\b|card|licen[cs]e|passport/, card],
  [/watch|fitbit/, watch],
  [/ring|jewel|necklace|bracelet/, ring],
];

export function ItemArt({ description, category }: { description: string; category: string }) {
  const draw = (text: string) => DRAWINGS.find(([pattern]) => pattern.test(text.toLowerCase()))?.[1];
  const drawing = draw(description) ?? draw(category) ?? parcel;
  return (
    <svg viewBox="0 0 120 90" className="h-full w-full bg-[#E3EBF5]" aria-hidden="true">
      <ellipse cx="60" cy="81" rx="36" ry="3.500" fill="#101B2D" opacity=".1" />
      {drawing(inkFor(description))}
    </svg>
  );
}
