export function Footer() {
  return (
    <footer className="footer">
      <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer" aria-label="TMDB">
        <img src="/tmdb-logo.svg" alt="TMDB" height={10} />
      </a>
      <span>
        This product uses the TMDB API but is not endorsed or certified by TMDB. Locations from{' '}
        <a href="https://www.wikidata.org/" target="_blank" rel="noreferrer">
          Wikidata
        </a>
        , maps ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>{' '}
        contributors. Streaming data by{' '}
        <a href="https://www.justwatch.com/" target="_blank" rel="noreferrer">
          JustWatch
        </a>
        .
      </span>
    </footer>
  );
}
