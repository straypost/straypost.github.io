// Renders the account emails into supabase/templates. Run after changing config/app.json.
import { readFileSync, writeFileSync } from 'node:fs'
const { name } = JSON.parse(readFileSync(new URL('../config/app.json', import.meta.url), 'utf8')) as { name: string }

interface Mail { file: string; type: string; heading: string; body: string; button: string; footer: string }
const mails: Mail[] = [
  {
    file: 'confirmation', type: 'email', heading: 'Confirm your address',
    body: `Someone, hopefully you, used this address to open a ${name} account. Confirm it and you can start playing.`,
    button: 'Confirm address', footer: 'If this was not you, ignore this email and no account will be opened.',
  },
  {
    file: 'recovery', type: 'recovery', heading: 'Choose a new password',
    body: `We were asked to reset the password on your ${name} account. The link works once and expires in an hour.`,
    button: 'Choose a password', footer: 'If you did not ask for this, ignore this email. Your password stays the same.',
  },
  {
    file: 'email_change', type: 'email_change', heading: 'Confirm your change of address',
    body: `Your ${name} account is moving to {{ .NewEmail }}. To protect the account, the link has to be opened from both the old and the new inbox.`,
    button: 'Confirm the change', footer: 'If you did not ask for this, do not open the link, and change your password.',
  },
]
// token_hash links work on any device. A ?code= link only works in the browser that asked for it.
const page = (m: Mail) => `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#d5e1e6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#d5e1e6;padding:32px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fbfcfa;">
<tr><td style="font-size:0;line-height:0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
${'<td height="10" bgcolor="#c62f2d"></td><td height="10" bgcolor="#fbfcfa"></td><td height="10" bgcolor="#23509a"></td><td height="10" bgcolor="#fbfcfa"></td>'.repeat(4)}
</tr></table>
</td></tr>
<tr><td style="padding:32px 32px 28px;font-family:Georgia,'Times New Roman',serif;color:#14233a;">
<p style="margin:0 0 24px;font:bold 15px Arial,Helvetica,sans-serif;color:#23509a;">${name}</p>
<h1 style="margin:0 0 12px;font:bold 26px/1.2 Arial,Helvetica,sans-serif;">${m.heading}</h1>
<p style="margin:0 0 24px;font-size:17px;line-height:1.55;">${m.body}</p>
<p style="margin:0 0 28px;"><a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=${m.type}" style="display:inline-block;padding:13px 22px;background:#14233a;color:#ffffff;font:bold 16px Arial,Helvetica,sans-serif;text-decoration:none;">${m.button}</a></p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#4a5a70;">${m.footer}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`
for (const m of mails) writeFileSync(new URL(`../supabase/templates/${m.file}.html`, import.meta.url), page(m))
console.log(`Wrote ${mails.length} templates for ${name}`)
