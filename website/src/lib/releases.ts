export const repo = 'backrunner/r2browser';
export const repository = `https://github.com/${repo}`;
export const releasesUrl = repository + '/releases';
export type Channel = 'stable' | 'beta';
export interface Installer {
  platform: string;
  format: string;
  url: string;
  size: number;
}
export interface Release {
  version: string;
  date: string;
  installers: Installer[];
  cached?: boolean;
}
export type Catalog = Record<Channel, Release | null | 'unavailable'>;
