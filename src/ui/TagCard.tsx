import { Link } from 'react-router-dom';
import type { PublicItem } from '../data/types';
import { placeName, when } from '../lib/display';
import { usePhone } from '../lib/usePhone';
import { ItemPicture } from '.';

/** One found item, drawn as the paper tag the desk ties to it. */
export function TagCard({ item, to }: { item: PublicItem; to: string }) {
  return (
    <Link to={to} className="group block h-full rounded-xl">
      <div className="tag flex h-full flex-col rounded-b-xl pt-8">
        <ItemPicture item={item} className="mx-2.5 aspect-[4/3] rounded sm:mx-3" />
        <div className="flex flex-1 flex-col px-3 pb-3 pt-3 sm:px-4">
          <h3 className="line-clamp-2 text-pretty text-[17px] font-bold leading-snug decoration-2 underline-offset-4 group-hover:underline">{item.description}</h3>
          <p className="mt-1 text-sm text-ink-soft">{placeName(item.building)}</p>
          <div className="mt-auto flex items-baseline justify-between gap-2 pt-3 text-sm text-ink-soft">
            <span>Found {when(item.date_found)}</span>
            <span className="stamp text-base text-ink" title="Tag number">{item.tag}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

/** The likeliest match gets the room to be recognized. */
export function BigTag({ item, to }: { item: PublicItem; to: string }) {
  const phone = usePhone();
  if (phone) {
    return (
      <Link to={to} className="panel block overflow-hidden">
        <ItemPicture item={item} className="aspect-[16/10]" />
        <div className="p-4">
          <h3 className="text-2xl font-bold leading-tight">{item.description}</h3>
          <p className="mt-1 text-ink-soft">{placeName(item.building)}, {when(item.date_found)}</p>
          <span className="btn-primary mt-4 w-full">This is mine</span>
        </div>
      </Link>
    );
  }
  return (
    <Link to={to} className="group block rounded-xl">
      <div className="tag grid rounded-b-xl pt-9 md:grid-cols-[440px_1fr]">
        <ItemPicture item={item} className="mx-3 aspect-[16/10] rounded md:mb-4 md:ml-4 md:mr-0 md:aspect-[4/3]" />
        <div className="flex flex-col px-4 pb-5 pt-4 md:px-9 md:pb-8 md:pt-3">
          <h3 className="shout text-pretty text-3xl sm:text-[42px]">{item.description}</h3>
          <dl className="mt-4 divide-y divide-line-strong border-y border-line-strong">
            {[['Where it is', placeName(item.building)], ['Found', when(item.date_found)], ['Tag', item.tag]].map(([name, value]) => (
              <div key={name} className="flex items-baseline justify-between gap-4 py-2"><dt className="text-ink-soft">{name}</dt><dd className={name === 'Tag' ? 'stamp text-xl' : 'font-semibold first-letter:uppercase'}>{value}</dd></div>
            ))}
          </dl>
          <span className="btn-primary mt-5 w-full group-hover:bg-deep-soft md:mt-auto">This is mine</span>
        </div>
      </div>
    </Link>
  );
}

export function TagGrid({ items, campus }: { items: PublicItem[]; campus: string }) {
  const phone = usePhone();
  if (phone) {
    return (
      <ul className="divide-y divide-line-strong/60">
        {items.map((item) => (
          <li key={item.id}>
            <Link to={`/${campus}/item/${item.id}`} className="flex items-center gap-4 py-3">
              <ItemPicture item={item} className="h-16 w-20 shrink-0 rounded-md [&>span]:hidden" />
              <span className="min-w-0">
                <span className="line-clamp-2 block font-display text-lg font-bold leading-snug">{item.description}</span>
                <span className="block text-sm text-ink-soft">{placeName(item.building)}, {when(item.date_found)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
      {items.map((item) => <li key={item.id}><TagCard item={item} to={`/${campus}/item/${item.id}`} /></li>)}
    </ul>
  );
}
