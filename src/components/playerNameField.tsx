import { XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "react-oidc-context";

import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { usePlayerToken } from "@/hooks/usePlayerToken";
import {
  isPlayerName,
  type NameCheckReply,
  PLAYERS_PATH,
} from "@/lib/scoresApi";
import { useUserStore } from "@/store/gameStore";

// How long typing has to stop before the name is checked
const CHECK_DELAY_MS = 400;

// "unknown": the check failed or was rate-limited, so no verdict is shown
type Verdict = NameCheckReply["status"] | "unknown";

// "typing": a valid name that hasn't been asked about yet. "failed": Play
// couldn't claim the name for a reason other than it being taken.
type FieldState =
  "empty" | "invalid" | "typing" | "checking" | "failed" | Verdict;

type Answer = { name: string; verdict: Verdict };

// token: a signed-in player's access token, so the server can answer "yours"
const checkName = async (
  name: string,
  token: string | undefined,
  signal: AbortSignal,
) => {
  const res = await fetch(`${PLAYERS_PATH}/${encodeURIComponent(name)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal,
  });

  // SAFETY: the players API answers 200 with a NameCheckReply
  return res.ok ? ((await res.json()) as NameCheckReply).status : "unknown";
};

const fieldState = (
  input: string,
  asked: string,
  answer?: Answer,
): FieldState => {
  if (input === "") return "empty";

  if (!isPlayerName(input)) return "invalid";

  if (asked !== input) return "typing";

  return answer?.name === input ? answer.verdict : "checking";
};

/**
 * Checks input once typing stops, or straight away on checkNow (focus moving
 * on). Never asks about a name that breaks the naming rule, and never asks
 * twice in a row about the same name.
 */
function useNameCheck(input: string) {
  const playerToken = usePlayerToken();
  const [asked, setAsked] = useState(input);
  const [answer, setAnswer] = useState<Answer>();

  useEffect(() => {
    const timer = setTimeout(() => setAsked(input), CHECK_DELAY_MS);

    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    if (!isPlayerName(asked)) return;

    const controller = new AbortController();

    playerToken()
      .then((token) => checkName(asked, token, controller.signal))
      .catch(() => "unknown" as const)
      .then((verdict) => {
        if (!controller.signal.aborted) setAnswer({ name: asked, verdict });
      });

    return () => controller.abort();
  }, [asked, playerToken]);

  return {
    state: fieldState(input, asked, answer),
    checkNow: () => setAsked(input),
  };
}

// Draws itself in through the .tick rule in index.css
function Tick({ label }: { label: string }) {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="tick size-4 text-lime-600"
    >
      <path d="M20 6 9 17l-5-5" pathLength={1} />
    </svg>
  );
}

function StatusIcon({ state }: { state: FieldState }) {
  if (state === "checking") return <Spinner aria-label="Checking name" />;

  if (state === "free") return <Tick label="Name is free" />;

  if (state === "yours") return <Tick label="Name is yours" />;

  if (state === "taken")
    return (
      <XIcon
        role="img"
        aria-label="Name is taken"
        className="text-destructive size-4"
      />
    );

  return null;
}

function Description({ state }: { state: FieldState }) {
  const auth = useAuth();

  if (state === "invalid") return "Use 3 to 16 letters, numbers, _ or -.";

  if (state === "taken") return "Player name taken. Choose another.";

  if (state === "failed") return "Couldn't save your player name. Try again.";

  if (state === "yours") return "Welcome back";

  if (state !== "free") return "Choose a unique player name for your game.";

  if (auth.isAuthenticated) return "Your scores will be saved under this name.";

  return (
    <button
      type="button"
      className="hover:text-primary text-left underline underline-offset-4 hover:cursor-pointer"
      onClick={() => void auth.signinRedirect()}
    >
      Set up a player account to save your scores and see how you compare with
      the top scorers
    </button>
  );
}

// What Play's last claim of input says, if it was refused
const claimState = (
  input: string,
  takenName?: string,
  failedName?: string,
): FieldState | undefined => {
  if (input === takenName) return "taken";

  if (input === failedName) return "failed";

  return undefined;
};

/**
 * The home page Player Name field. The raw input stays here; only a name
 * that keeps the naming rule reaches the user store. takenName: a name Play
 * failed to claim, shown as taken while it is in the field. failedName: a
 * name Play couldn't claim for another reason, shown as an error.
 */
export function PlayerNameField({
  takenName,
  failedName,
}: {
  takenName?: string;
  failedName?: string;
}) {
  const { name, setName } = useUserStore();
  const [input, setInput] = useState(name);
  const check = useNameCheck(input);
  const { checkNow } = check;
  const state = claimState(input, takenName, failedName) ?? check.state;
  const invalid = ["invalid", "taken", "failed"].includes(state);

  return (
    <FieldGroup>
      <Field data-invalid={invalid}>
        <FieldLabel htmlFor="input-field-username">Player name</FieldLabel>
        <div className="relative">
          <Input
            id="input-field-username"
            type="text"
            className="pr-9"
            placeholder="Enter your player name"
            aria-describedby="input-field-username-description"
            aria-invalid={invalid}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setName(e.target.value);
            }}
            onBlur={checkNow}
          />
          <span className="absolute top-1/2 right-3 -translate-y-1/2">
            <StatusIcon state={state} />
          </span>
        </div>
        <FieldDescription id="input-field-username-description">
          <Description state={state} />
        </FieldDescription>
      </Field>
    </FieldGroup>
  );
}
