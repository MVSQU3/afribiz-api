export const en = {
  unreadMessagesSubject: (businessTitle: string) => `New messages for: ${businessTitle}`,
  unreadMessagesBody: (count: number, businessTitle: string) => `
    Hello,
    
    You have received ${count} new unread message(s) regarding your listing "${businessTitle}".
    
    Log in to your seller dashboard to reply.
    
    The Afribiz Team
  `,
};
