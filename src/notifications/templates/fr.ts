export const fr = {
  unreadMessagesSubject: (businessTitle: string) => `Nouveaux messages pour : ${businessTitle}`,
  unreadMessagesBody: (count: number, businessTitle: string) => `
    Bonjour,
    
    Vous avez reçu ${count} nouveau(x) message(s) non lu(s) concernant votre annonce "${businessTitle}".
    
    Connectez-vous à votre espace vendeur pour y répondre.
    
    L'équipe Afribiz
  `,
};
