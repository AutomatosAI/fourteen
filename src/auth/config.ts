// Sign-in contracts with the server (D-NO-HARDCODE): every name the server must also know is here.
//
// The session token is Clerk's default one, from getToken() with no JWT template. Automatos Go asks
// for its "mobile" template, which Automatos's server needs; Fourteen signs in on its own Clerk
// application, which has no template, and Fourteen's server verifies the default token (TEMPLATE.md,
// sign-in).

/** Sign-in needs both the build's server address and its Clerk publishable key (KC2). */
export function hostedSignInConfigured(values: {
  readonly serverUrl: string;
  readonly clerkPublishableKey: string;
}): boolean {
  return values.serverUrl !== '' && values.clerkPublishableKey !== '';
}
