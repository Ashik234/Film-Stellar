export interface ClusterMeta {
  name: string;
  x: number;
  y: number;
}

export interface CodeName {
  code: string;
  name: string;
}

export interface MapJson {
  v: number;
  media: string;
  built: string;
  count: number;
  genres: string[];
  clusters: ClusterMeta[];
  gems: { minRating: number; maxVotes: number };
  /** Lookup tables, most films first (data built before Update 2 has none). */
  countries?: CodeName[];
  languages?: CodeName[];
  films: {
    id: number[];
    title: string[];
    year: number[];
    x: number[];
    y: number[];
    cluster: number[];
    size: number[];
    genres: number[];
    rating: number[];
    votes: number[];
    director: string[];
    /** 1 = hidden gem (pipeline-computed: thresholds + eligibility). */
    gem?: number[];
    /** Index into countries / languages; -1 = unknown. */
    country?: number[];
    lang?: number[];
  };
}

export interface Catalog {
  count: number;
  built: string;
  genres: string[];
  clusters: ClusterMeta[];
  gems: { minRating: number; maxVotes: number };
  id: Int32Array;
  title: string[];
  year: Int16Array;
  x: Float32Array;
  y: Float32Array;
  cluster: Uint8Array;
  size: Float32Array;
  genreMask: Uint32Array;
  rating: Uint8Array;
  votes: Int32Array;
  director: string[];
  gem: Uint8Array;
  country: Int16Array;
  lang: Int16Array;
  countries: CodeName[];
  languages: CodeName[];
  /** Index of English in `languages` (-1 if absent): "Outside Hollywood" excludes it. */
  englishLang: number;
  byTmdbId: Map<number, number>;
}

export interface PersonRef {
  id: number;
  name: string;
}

export interface CastRef extends PersonRef {
  order: number;
}

export interface FilmDetails {
  tmdbId: number;
  overview: string;
  runtime: number;
  language: string;
  originalTitle: string;
  genres: string[];
  poster: string;
  directors: PersonRef[];
  cast: CastRef[];
  neighbours: number[];
  sims: number[];
  /** TMDB collection id when the collection has 2+ catalog films. */
  collection?: number | null;
}

export interface PersonEntry {
  id: number;
  name: string;
  films: number[];
}

export interface People {
  directors: PersonEntry[];
  actors: PersonEntry[];
}

export interface Loc {
  name: string;
  lat: number;
  lon: number;
}

export interface Vectors {
  n: number;
  dim: number;
  data: Float32Array;
}
