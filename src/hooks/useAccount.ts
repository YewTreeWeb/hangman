import { useAuth } from "react-oidc-context";

import { useUserStore } from "@/store/gameStore";

/**
 * Gives the player's sign-in state, and the one way to sign in or out of
 * Zitadel. Zitadel sends the player back to the app root either way (ADR 0003).
 *
 * @returns isSignedIn, the claimedName Play claimed for the account ("" for a
 * guest), and signIn and signOut, which redirect to Zitadel.
 */
export const useAccount = () => {
  const auth = useAuth();
  const { claimedName } = useUserStore();

  return {
    isSignedIn: auth.isAuthenticated,
    claimedName: auth.isAuthenticated ? claimedName : "",
    signIn: () => void auth.signinRedirect(),
    signOut: () => void auth.signoutRedirect(),
  };
};
