export interface MediaConfig {
  key: 'movie' | 'tv';
  dataPath: string;
  noun: string;
  nounPlural: string;
  makerLabel: string;
  routeItem: string;
  tmdbPath: string;
}

export const MEDIA: MediaConfig = {
  key: 'movie',
  dataPath: '/data/movie',
  noun: 'film',
  nounPlural: 'films',
  makerLabel: 'Director',
  routeItem: 'film',
  tmdbPath: 'movie',
};
