declare module 'app-store-scraper' {
  export interface AppStoreApp {
    id: number;
    appId: string;
    title: string;
    url: string;
    description: string;
    icon: string;
    genres: string[];
    genreIds: string[];
    primaryGenre: string;
    primaryGenreId: number;
    contentRating: string;
    languages: string[];
    size: string;
    requiredOsVersion: string;
    released: string;
    updated: string;
    releaseNotes: string;
    version: string;
    price: number;
    currency: string;
    free: boolean;
    developerId: number;
    developer: string;
    developerUrl: string;
    developerWebsite: string;
    score: number;
    reviews: number;
    currentVersionScore: number;
    currentVersionReviews: number;
    screenshots: string[];
    ipadScreenshots: string[];
    appletvScreenshots: string[];
    supportedDevices: string[];
  }

  export interface AppStoreReview {
    id: string;
    userName: string;
    userUrl: string;
    version: string;
    score: number;
    title: string;
    text: string;
    url: string;
    updated: string;
  }

  export interface SearchOptions {
    term: string;
    num?: number;
    country?: string;
    lang?: string;
    price?: 'free' | 'paid' | 'all';
  }

  export interface AppOptions {
    id: string | number;
    appId?: string;
    country?: string;
    lang?: string;
    ratings?: boolean;
  }

  export interface ReviewsOptions {
    id: string | number;
    appId?: string;
    country?: string;
    page?: number;
    sort?: 'recent' | 'helpful';
  }

  export function search(options: SearchOptions): Promise<AppStoreApp[]>;
  export function app(options: AppOptions): Promise<AppStoreApp>;
  export function reviews(options: ReviewsOptions): Promise<AppStoreReview[]>;

  export const sort: {
    RECENT: 'recent';
    HELPFUL: 'helpful';
  };
}
