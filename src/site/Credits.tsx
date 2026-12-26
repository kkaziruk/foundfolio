import credits from '../data/photos/credits.json';

const LICENCE = 'https://creativecommons.org/licenses/by/2.0/';
const link = 'font-semibold text-brand-700 underline underline-offset-2 hover:text-ink';

/** The licence of the example photos asks for the photographer, the title and a link. */
export default function Credits() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-4xl font-bold">Photo credits</h1>
      <p className="mt-4 text-ink-soft">
        The example items use these photos, cropped and resized, under the <a className={link} href={LICENCE} target="_blank" rel="noreferrer">Creative Commons Attribution 2.0 licence</a>.
        The photographers have no connection to FoundFolio.
      </p>
      <ul className="mt-8 divide-y divide-line border-y border-line">
        {credits.map((photo) => (
          <li key={photo.file} className="py-3">
            <a className={`${link} break-words`} href={photo.url} target="_blank" rel="noreferrer">{photo.title}</a>
            <span className="text-ink-soft"> by {photo.by}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
