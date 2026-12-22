# Tips, contact and desktop spins

The homepage ends with a coffee-tip section followed by Ryan Kane's contact card. USD tips default to $5 and accept custom amounts from $0.50 to $999,999.99, within the supported Stripe USD amount range. Arc Randoms never collects card details. The server creates a one-time Stripe-hosted Checkout session using the exact selected amount. Tips do not unlock features.

## Activate Stripe

1. Create or use your own Stripe account, complete its required activation, and open its API keys page. Start in test mode.
2. Set the private `STRIPE_SECRET_KEY` in `.env.local` for development or Vercel's environment settings for production. Never prefix this key with `NEXT_PUBLIC_`, commit it, or paste it into chat.
3. Set `NEXTAUTH_URL` to the actual application origin, such as `https://arcrandoms.vercel.app` in production. This controls accepted request origins and Checkout return URLs.
4. Redeploy/restart and verify the full flow in Stripe test mode. Use a live key only when the account is ready to receive tips.

The site sends decimal amounts as validated integer cents and uses request idempotency keys. Return URLs come from server configuration. Checkout URLs must belong to Stripe. A return to the site is not treated as verified payment: the app grants no entitlements, sends no payment-confirmation emails, and uses no client query string as proof of payment. Stripe supplies its own payment confirmation/receipt according to your account settings. There is no webhook-based payment ledger in this app. Do not add paid features without implementing verified payment events.

Without a key the tip section stays visible with $5 selected, but its button is disabled and says tips are not available yet. API calls also fail safely. No real Stripe account, checkout, charge, bank connection or payout has been created or verified in this workspace.

Stripe is the selected provider. Its published U.S. domestic-card price is 2.9% + $0.30 per successful transaction; pricing varies with account, country and payment method. PayPal can be a secondary option later. Buy Me a Coffee offers a creator-specific flow but charges a platform fee in addition to payment processing.

- [Stripe Checkout session API](https://docs.stripe.com/api/checkout/sessions/create)
- [Stripe pricing](https://stripe.com/pricing)
- [Stripe supporter-chosen Payment Links](https://support.stripe.com/questions/how-to-accept-donations-through-stripe?locale=en-US)
- [PayPal sending and receiving payments](https://www.paypal.com/us/cshelp/article/how-do-i-send-money-help293)
- [Buy Me a Coffee terms and fee](https://buymeacoffee.com/terms)

## Activate protected email reveal

1. Create a managed Cloudflare Turnstile widget. It does not require moving your site or DNS to Cloudflare.
2. Allow the actual app hostname in the widget, including `arcrandoms.vercel.app` for production and `localhost` if developing locally.
3. Configure `TURNSTILE_SITE_KEY` and the private `TURNSTILE_SECRET_KEY`. Both are required. Keep the secret out of client code and chat.
4. `CONTACT_EMAIL` defaults server-side to the requested `Ryankane91@gmail.com`. The address is not serialized into the homepage or public configuration.
5. Redeploy/restart and test the widget with the actual hostname. Siteverify must succeed with that hostname and the `contact_email` action before the email endpoint returns the address.

The widget loads after Reveal email is clicked. Its token is sent to the server, which calls Cloudflare's Siteverify API. Expired, failed, wrong-hostname and wrong-action proofs are rejected. Responses are private and uncached. Missing configuration or provider outages keep the address hidden. No fallback checkbox bypasses verification, and no contact message is automatically sent. This reduces automated harvesting; a person who reveals an address can still copy or share it.

- [Turnstile integration](https://developers.cloudflare.com/turnstile/get-started/)
- [Mandatory server verification](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
- [Turnstile CSP requirements](https://developers.cloudflare.com/turnstile/reference/content-security-policy/)

## Why some desktops skipped spins

The previous code skipped the entire reveal when `prefers-reduced-motion: reduce` matched. CSS independently removed the wheel animation. Desktop operating systems and browsers can report this preference even when a phone does not. There is no desktop-specific generation branch in the app.

Every rolling page now always plays the wheel animation, regardless of the system reduced-motion preference or any old stored spin setting. The spin settings control has been removed. Completed-loadout scanning effects also always play. Other page transitions still follow the system. The manual Skip reveal button remains available for an individual roll.

Spins preserve the five-second duration and half-second stagger. Tests emulate desktop reduced motion, including a previously saved skip preference, and verify actual CSS duration and changing transforms. This confirms one cause; it does not establish the settings or extensions on every reporting user's computer.

## Completion scan and sound on desktop

A December 21 desktop reproduction found that remaining reduced-motion CSS hid the completed-loadout overlays (`display: none`) and shortened animation duration to 0.001ms, even though wheel animations had already been fixed. JavaScript independently removed individual item chimes under that preference. The completion sequence now keeps its 1.1-second manifest sweep, 520ms staggered item sweeps and full chimes under either system setting. Motion preference changes no longer cancel scheduled completion sounds.

Direct rolling-page visits and refreshes intentionally do not create an AudioContext before a user gesture. That leaves their automatic completion silent. An existing context can also become suspended. Playback now attempts to resume existing contexts. Sound begins after a roll or sound-toggle gesture and respects the saved mute choice. Completion effects play automatically; there is no replay control. Hidden tabs stop sound as before.

Browser autoplay restrictions, a muted browser tab, output-device settings and unsupported Web Audio remain outside the site's control. The app cannot promise sound before activation or override browser/OS mute. These are reproduced app causes and tested recovery paths, rather than evidence about every reporting user's device. See [Chrome's Web Audio autoplay requirements](https://developer.chrome.com/blog/autoplay#web_audio) and [MDN's system reduced-motion mapping](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion).
