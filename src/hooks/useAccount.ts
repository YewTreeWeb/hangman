import { useAuth } from "react-oidc-context";

import { useUserStore } from "@/store/gameStore";

/**
 * The player's sign-in state, and the one way to sign in or out of Zitadel.
 * Zitadel sends the player back to the app root either way (ADR 0003).
 * claimedName is only a name Play claimed for the account, so a guest has none.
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
