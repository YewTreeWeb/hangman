import { useCallback } from "react";
import { useAuth } from "react-oidc-context";

/**
 * Gets the signed-in player's access token for an API request, renewing it
 * first if it has expired. automaticSilentRenew renews ahead of expiry, so
 * this covers a tab that slept past it.
 *
 * @returns A function that resolves to the token, or undefined for a guest or
 * when renewal fails, so that request goes as a guest's.
 */
export const usePlayerToken = () => {
  const { user, signinSilent } = useAuth();

  return useCallback(async () => {
    if (!user?.expired) return user?.access_token;

    return (await signinSilent().catch(() => null))?.access_token;
  }, [user, signinSilent]);
};
