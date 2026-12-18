import { useAccount } from "@/hooks/useAccount";

import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

// The home page's sign-in state; no game is in progress here, so signing
// in or out needs no confirmation and has no score to save
export function AccountBadge() {
  const { isSignedIn, claimedName, signIn, signOut } = useAccount();

  if (!isSignedIn) {
    return (
      <Button variant="outline" size="sm" onClick={signIn}>
        Sign in
      </Button>
    );
  }

  const label = claimedName ? `Signed in as ${claimedName}` : "Signed in";

  return (
    // Wraps rather than overflowing at phone width
    <div className="flex max-w-full flex-wrap items-center justify-end gap-2">
      <Badge
        role="status"
        aria-label={label}
        variant="outline"
        className="max-w-full gap-1.5"
      >
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full bg-lime-600"
        />
        <span className="truncate">{claimedName || "Signed in"}</span>
      </Badge>
      <Button variant="outline" size="sm" onClick={signOut}>
        Sign out
      </Button>
    </div>
  );
}
