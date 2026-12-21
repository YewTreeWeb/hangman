import { useAccount } from "@/hooks/useAccount";

import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

/**
 * The home page account corner: Sign in for a guest, or the signed-in
 * player's claimed Player Name with Sign out.
 *
 * @returns The sign-in button, or the account badge and sign-out button.
 */
export function AccountBadge() {
  const { isSignedIn, claimedName, signIn, signOut } = useAccount();

  if (!isSignedIn) {
    return (
      <Button
        variant="outline"
        className="pointer-coarse:min-h-11"
        onClick={signIn}
      >
        Sign in
      </Button>
    );
  }

  return (
    <div className="flex max-w-full flex-wrap items-center justify-end gap-2">
      <Badge variant="outline" className="max-w-full gap-1.5">
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full bg-lime-600"
        />
        {claimedName ? (
          <span className="truncate">
            <span className="sr-only">Signed in as </span>
            {claimedName}
          </span>
        ) : (
          <span className="truncate">Signed in</span>
        )}
      </Badge>
      <Button
        variant="outline"
        className="pointer-coarse:min-h-11"
        onClick={signOut}
      >
        Sign out
      </Button>
    </div>
  );
}
