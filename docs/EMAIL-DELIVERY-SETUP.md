# Afrodar email delivery and confirmation

Status: implementation prepared; production delivery is blocked until a sending domain is active and custom SMTP is configured.

## Why this is required

Supabase's built-in Auth mailer is for testing only. It restricts delivery to project-team addresses and currently allows only two messages per hour. This is the cause of the observed `429 over_email_send_rate_limit` responses. Do not disable email confirmation to work around it.

Supabase also documents that default confirmation links are single-use. Email security scanners can open a link before the user does, consuming the token. The confirmation page in this repository now waits for an explicit user click before calling `verifyOtp` when it receives a `token_hash`.

## Current app behavior

- Email/password sign-up continues to use Supabase Auth.
- The redirect target currently remains the Afrodar GitHub Pages app root.
- `frontend/auth-confirm.html` supports a `token_hash` confirmation route and only consumes that token after the user presses the confirmation button.
- The current default Supabase email template still uses Supabase's normal `ConfirmationURL` flow. The scanner-resistant route becomes active only after the confirmation email template is changed to the token-hash link below.
- No service keys, SMTP passwords, Resend API keys, or Supabase access tokens belong in this repository or frontend code.

## Provider choice

Initial provider: Resend SMTP.

A Resend test sender such as `onboarding@resend.dev` is not a production workaround: without a verified sender domain, it is restricted to testing against the Resend account owner's address. Do not promise delivery to arbitrary Afrodar users until the sending domain is verified.

## After Afrodar's domain becomes active

1. Create/sign in to the Resend account owned by the Afrodar project owner.
2. Add a dedicated authentication sending subdomain, preferably `auth.<AFRODAR_DOMAIN>` or `mail.<AFRODAR_DOMAIN>`.
3. Copy the exact DNS records Resend provides into the domain registrar/DNS host. Verify the domain in Resend.
4. Create a Resend API key with **Sending access** only, scoped to the verified domain.
5. In Supabase Authentication SMTP settings, configure:
   - Host: `smtp.resend.com`
   - Port: `465` (SSL) or `587` (STARTTLS)
   - Username: `resend`
   - Password: the Resend API key (secret; enter only in Supabase's secret field)
   - Sender: `Afrodar <no-reply@auth.<AFRODAR_DOMAIN>>` (replace with the verified sender)
6. Keep email confirmations enabled. Set a sensible email rate limit after SMTP is working; the documented custom-SMTP dashboard default is 30 emails/hour.
7. Add the exact GitHub Pages callback to Supabase's Auth redirect allow list:
   `https://dabab-97.github.io/afrodar-app/auth-confirm.html`
   Also retain the app root callback:
   `https://dabab-97.github.io/afrodar-app/`
8. Update the **Confirm signup** email template to use a direct token-hash link. Because `emailRedirectTo` is the Afrodar app root and ends in a slash, use:

   `<a href="{{ .RedirectTo }}auth-confirm.html?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}">Confirm your Afrodar email</a>`

9. Disable click/link tracking for authentication messages in Resend. Tracking rewrites can break one-time Auth links.
10. Test with two new addresses that are not project-team members:
    - sign up once;
    - open the message;
    - confirm the page loads without consuming the token;
    - press **تأكيد البريد الإلكتروني** once;
    - confirm redirect to Afrodar and successful sign-in;
    - request one password reset and verify that it also arrives.
11. Inspect Auth logs for delivery errors and check that no repeated 429 or invalid/consumed-token errors occur.

## Important operational limits

- Do not turn off Confirm email or manually mark users as confirmed.
- Do not put SMTP credentials or provider API keys in GitHub, frontend environment variables, browser code, chat, or Notion.
- Do not send repeated test messages while the project remains on the built-in mailer.
- The DNS and provider steps cannot be completed until the domain is active. The app-side confirmation page is prepared in the development branch, but this alone does not remove Supabase's outbound-email restrictions.
