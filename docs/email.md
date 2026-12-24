# Account email

Supabase's built-in mailer sends about 2 emails an hour and only to members of your Supabase team, so real players cannot confirm an account until you set up your own SMTP provider. These steps use **Brevo** (free: 300 emails a day).

## Do I need a domain?

No, but it helps. Without a domain, Brevo replaces your sender address with one ending in `@brevosend.com`. The emails work, look less personal and are more likely to land in spam. Addresses at Gmail, Yahoo and similar cannot be authenticated. If you buy a domain later, authenticate it in Brevo and change the sender address in step 3.

## Steps

1. Create an account at <https://www.brevo.com/>. In **Senders, domains & dedicated IPs**, add a sender with your own email address and type in the 6-digit code they send you.
2. Open **SMTP & API**, tab **SMTP**. Note the login, and generate an SMTP key. Brevo may ask you to activate sending for a new account first.
   Then open **Settings > Security > Authorized IPs** and make sure blocking is **deactivated for SMTP keys**. Supabase sends from changing addresses, and with blocking on, every sign-up fails with `525 5.7.1 Unauthorized IP address`.
3. In Supabase, open **Authentication > Emails > SMTP Settings**, turn on custom SMTP and fill in:

   | Field | Value |
   | --- | --- |
   | Sender email | the sender from step 1 |
   | Sender name | Straypost |
   | Host | `smtp-relay.brevo.com` |
   | Port | `587` |
   | Username | the SMTP login from step 2 (not your account email) |
   | Password | the SMTP key from step 2 |

   The key lives only in Supabase. Do not put it in this repository or in GitHub.
4. In **Authentication > Emails > Templates**, paste each file from `supabase/templates` as the message body:

   | Template | File | Subject |
   | --- | --- | --- |
   | Confirm sign up | `confirmation.html` | Confirm your address |
   | Reset password | `recovery.html` | Choose a new password |
   | Change email address | `email_change.html` | Confirm your change of address |

   Do this after step 3: free projects created since June 2026 cannot edit templates while they use the built-in mailer.
5. In **Authentication > Rate Limits**, check the emails per hour. Custom SMTP starts at 30.
6. Sign up on the site with a second address and open the link on your phone. That tests both delivery and the template, because the default Supabase links only work in the browser that asked for them.

After changing the name in `config/app.json`, run `npm run emails` and paste the templates again.

## When sign-up fails

Run `npx supabase logs --remote --service auth --since 1h` and look for `error` on `/signup`. That is the mail provider's own answer.
