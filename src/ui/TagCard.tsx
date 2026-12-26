import { Link } from 'react-router-dom';
import type { PublicItem } from '../data/types';
import { placeName, when } from '../lib/display';
import { ItemPicture } from '.';

/** One found item, drawn as the paper tag the desk ties to it. */
export function TagCard({ item, to }: { item: PublicItem; to: string }) {
  return (
    <Link to={to} className="tag-shadow group block h-full rounded-xl transition-transform duration-200 hover:-translate-y-1">
      <div className="tag flex h-full flex-col rounded-b-xl pt-8">
        <ItemPicture item={item} className="mx-3 aspect-[4/3] rounded-md" />
        <div className="flex flex-1 flex-col px-4 pb-3 pt-3">
          <h3 className="line-clamp-2 text-pretty text-[17px] font-semibold leading-snug group-hover:text-brand-700">{item.description}</h3>
          <p className="mt-1 text-sm text-ink-soft">{placeName(item.building)}</p>
          <div className="mt-auto flex items-baseline justify-between gap-2 pt-3 text-sm text-ink-soft">
            <span>Found {when(item.date_found)}</span>
            <span className="tabular-nums text-ink-faint" title="Tag number">{item.tag}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export function TagGrid({ items, campus }: { items: PublicItem[]; campus: string }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
      {items.map((item) => <li key={item.id}><TagCard item={item} to={`/${campus}/item/${item.id}`} /></li>)}
    </ul>
  );
}
