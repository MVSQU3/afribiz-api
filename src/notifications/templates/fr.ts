import { AlertEmailData } from './alert-listing';

export const fr = {
  unreadMessagesSubject: (businessTitle: string) =>
    `Nouveaux messages pour : ${businessTitle}`,
  unreadMessagesBody: (count: number, businessTitle: string) => `
    Bonjour,

    Vous avez reçu ${count} nouveau(x) message(s) non lu(s) concernant votre annonce "${businessTitle}".

    Connectez-vous à votre espace vendeur pour y répondre.

    L'équipe Afribiz
  `,

  passwordResetSubject: () => 'Réinitialisation de votre mot de passe AfriBiz',
  passwordResetBody: (resetUrl: string, ttlMinutes: number) =>
    `
Bonjour,

Vous avez demandé à réinitialiser le mot de passe de votre compte AfriBiz.

Cliquez sur ce lien pour choisir un nouveau mot de passe :
${resetUrl}

Ce lien expire dans ${ttlMinutes} minutes et ne peut servir qu'une seule fois.

Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.

L'équipe AfriBiz
`.trim(),

  newListingsSubject: (count: number, label: string) =>
    count === 1
      ? `Une nouvelle annonce pour « ${label} »`
      : `${count} nouvelles annonces pour « ${label} »`,

  newListingsBody: ({
    label,
    listings,
    searchUrl,
    unsubscribeUrl,
  }: AlertEmailData) =>
    `
Bonjour,

${
  listings.length === 1
    ? 'Une nouvelle annonce correspond'
    : `${listings.length} nouvelles annonces correspondent`
} à votre alerte « ${label} » :

${listings
  .map((l) => `— ${l.title}\n  ${l.city} · ${l.price}\n  ${l.url}`)
  .join('\n\n')}

Voir toutes les annonces : ${searchUrl}

—
Vous recevez cet email parce que vous avez créé une alerte sur AfriBiz.
Ne plus recevoir cette alerte : ${unsubscribeUrl}
`.trim(),
};
