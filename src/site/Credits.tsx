import credits from '../data/photos/credits.json';

const link = 'font-semibold underline underline-offset-2 hover:no-underline';

/** The licences ask for the maker, the title, a link and a note that the photos were changed. */
export default function Credits() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-4xl font-extrabold">Photo credits</h1>
      <p className="mt-4 text-ink-soft">The example items use these photos, cut out and placed on a plain background. The people and companies who made them have no connection to FoundFolio.</p>
      <ul className="mt-8 divide-y divide-line-strong border-y border-line-strong">
        {credits.map((credit) => (
          <li key={credit.url} className="py-4">
            <p><a className={link} href={credit.url} target="_blank" rel="noreferrer">{credit.title}</a> by {credit.by}, <a className={link} href={credit.licence} target="_blank" rel="noreferrer">{credit.licenceName}</a></p>
            <p className="mt-1 text-sm text-ink-soft">{credit.builders ? `${credit.builders}. All photos except the key.` : 'The key.'}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
