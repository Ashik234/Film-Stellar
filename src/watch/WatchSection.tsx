import { posterUrl } from '../data/util';
import { COUNTRIES, countryName, menuName } from './country';
import { providerLink } from './providerLinks';

export interface Offers {
  s?: number[];
  r?: number[];
  b?: number[];
}
/** One film's watch/NN.json entry: trailer key + offers per market. */
export interface WatchEntry {
  t: string | null;
  w: Record<string, Offers>;
}
export type Providers = Record<string, { name: string; logo: string }>;

const KINDS: { key: keyof Offers; label: string }[] = [
  { key: 's', label: 'Stream' },
  { key: 'r', label: 'Rent' },
  { key: 'b', label: 'Buy' },
];

interface Props {
  tmdbId: number;
  /** Used to search for the film on the service itself. */
  film: { title: string; year: number };
  /** null: the film has no offers anywhere (still shows the plain message). */
  entry: WatchEntry | null;
  /** null: this build has no where-to-watch data, so the section is absent. */
  providers: Providers | null;
  country: string;
  onCountry: (code: string) => void;
}

export function WatchSection({ tmdbId, film, entry, providers, country, onCountry }: Props) {
  if (!providers) return null;
  const offers = entry?.w[country];
  const link = `https://www.themoviedb.org/movie/${tmdbId}/watch?locale=${country}`;
  return (
    <section className="watch">
      <div className="watch-head">
        <h3 className="section-title">Where to watch</h3>
        <select
          className="watch-country"
          aria-label="Country"
          value={country}
          onChange={(e) => onCountry(e.target.value)}
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {menuName(c.code)}
            </option>
          ))}
        </select>
      </div>
      {offers ? (
        KINDS.map(({ key, label }) =>
          offers[key]?.length ? (
            <div className="watch-row" key={key}>
              <span className="watch-kind">{label}</span>
              <span className="watch-logos">
                {offers[key]!.map((id) => {
                  const p = providers[String(id)];
                  if (!p) return null;
                  const to = providerLink(id, p.name, film, link);
                  const label = to.direct ? `Find ${film.title} on ${p.name}` : `${p.name} — watch options on TMDB`;
                  return (
                    <a
                      key={id}
                      href={to.href}
                      target="_blank"
                      rel="noreferrer"
                      title={label}
                      aria-label={`${label} (opens in a new tab)`}
                    >
                      {p.logo ? <img src={posterUrl(p.logo, 'w92')} alt="" loading="lazy" /> : <span>{p.name}</span>}
                    </a>
                  );
                })}
              </span>
            </div>
          ) : null,
        )
      ) : (
        <p className="con-hint">Not streaming in {countryName(country)} right now.</p>
      )}
      <p className="watch-credit">
        Streaming data by{' '}
        <a href="https://www.justwatch.com/" target="_blank" rel="noreferrer">
          JustWatch
        </a>
      </p>
    </section>
  );
}
