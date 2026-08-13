import { AlertEmailData } from './alert-listing';

export const en = {
  unreadMessagesSubject: (businessTitle: string) =>
    `New messages for: ${businessTitle}`,
  unreadMessagesBody: (count: number, businessTitle: string) => `
    Hello,

    You have received ${count} new unread message(s) regarding your listing "${businessTitle}".

    Log in to your seller dashboard to reply.

    The Afriqueexit Team
  `,

  passwordResetSubject: () => 'Reset your Afriqueexit password',
  passwordResetBody: (resetUrl: string, ttlMinutes: number) =>
    `
Hello,

You asked to reset the password of your Afriqueexit account.

Click this link to choose a new password:
${resetUrl}

This link expires in ${ttlMinutes} minutes and can only be used once.

If you did not make this request, ignore this message: your password stays unchanged.

The Afriqueexit Team
`.trim(),

  newListingsSubject: (count: number, label: string) =>
    count === 1
      ? `One new listing for "${label}"`
      : `${count} new listings for "${label}"`,

  newListingsBody: ({
    label,
    listings,
    searchUrl,
    unsubscribeUrl,
  }: AlertEmailData) =>
    `
Hello,

${
  listings.length === 1
    ? 'One new listing matches'
    : `${listings.length} new listings match`
} your alert "${label}":

${listings
  .map((l) => `— ${l.title}\n  ${l.city} · ${l.price}\n  ${l.url}`)
  .join('\n\n')}

Browse all listings: ${searchUrl}

—
You receive this email because you created an alert on Afriqueexit.
Stop receiving this alert: ${unsubscribeUrl}
`.trim(),
};
