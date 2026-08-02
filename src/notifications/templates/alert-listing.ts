/** Une annonce telle qu'elle apparaît dans un email d'alerte. */
export interface AlertListing {
  title: string;
  city: string;
  country: string;
  price: string;
  url: string;
}

export interface AlertEmailData {
  label: string;
  listings: AlertListing[];
  searchUrl: string;
  unsubscribeUrl: string;
}
