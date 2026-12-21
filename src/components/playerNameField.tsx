import { Icon, type IconNode, XIcon } from "lucide-react";
import { type Ref, useEffect, useState } from "react";

import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useAccount } from "@/hooks/useAccount";
import { usePlayerToken } from "@/hooks/usePlayerToken";
import {
  isPlayerName,
  type NameCheckReply,
  PLAYERS_PATH,
} from "@/lib/scoresApi";
import { useUserStore } from "@/store/gameStore";

const CHECK_DELAY_MS = 400;

const CHECK_TIMEOUT_MS = 10_000;

const CHECK_PATH_NODE: IconNode = [
  ["path", { d: "M20 6 9 17l-5-5", pathLength: 1, key: "check" }],
];

type Verdict = NameCheckReply["status"] | "unknown";

type FieldState = "empty" | "invalid" | "typing" | "checking" | Verdict;

interface Answer {
  name: string;
  verdict: Verdict;
}

const checkName = async (
  name: string,
  token: string | undefined,
  signal: AbortSignal,
): Promise<Verdict> => {
  const res = await fetch(`${PLAYERS_PATH}/${encodeURIComponent(name)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.any([signal, AbortSignal.timeout(CHECK_TIMEOUT_MS)]),
  });

  if (!res.ok) return "unknown";

  const reply: NameCheckReply = await res.json();

  return reply.status;
};

const fieldState = (
  input: string,
  asked: string,
  answer?: Answer,
): FieldState => {
  if (input === "") return "empty";

  if (asked !== input) return "typing";

  if (!isPlayerName(input)) return "invalid";

  return answer?.name === input ? answer.verdict : "checking";
};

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
      .catch((): Verdict => "unknown")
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

const statusIcon = (state: FieldState) => {
  if (state === "checking") return <Spinner aria-label="Checking name" />;

  if (state === "free" || state === "yours")
    return (
      <Icon
        aria-hidden="true"
        iconNode={CHECK_PATH_NODE}
        strokeWidth={3}
        className="tick size-4 text-lime-600"
      />
    );

  if (state === "taken")
    return <XIcon aria-hidden="true" className="text-destructive size-4" />;

  return null;
};

const description = (
  state: FieldState,
  isSignedIn: boolean,
  signIn: () => void,
) => {
  if (state === "invalid") return "Use 3 to 16 letters, numbers, _ or -.";

  if (state === "taken") return "Player name taken. Choose another.";

  if (state === "unknown") return "Couldn't check this name right now.";

  if (state === "yours") return "Welcome back.";

  if (state !== "free") return "Choose a unique player name.";

  if (isSignedIn) return "Your scores will be saved under this name.";

  return (
    <>
      Name is free.{" "}
      <button
        type="button"
        className="hover:text-primary text-left underline underline-offset-4 hover:cursor-pointer"
        onClick={signIn}
      >
        Sign in to save your Best Score and appear on the Leaderboard.
      </button>
    </>
  );
};

interface PlayerNameFieldProps {
  takenName?: string;
  ref?: Ref<HTMLInputElement>;
}

/**
 * The home page Player Name field. The raw input stays here; only a name
 * that keeps the naming rule reaches the user store.
 *
 * @param props - The field's props.
 * @param props.takenName - A name Play failed to claim, shown as taken while it is in the field.
 * @param props.ref - Ref to the name input, so Play can move focus back to it.
 * @returns The labelled name input with its check status and description.
 */
export function PlayerNameField({ takenName, ref }: PlayerNameFieldProps) {
  const { name, setName } = useUserStore();
  const { isSignedIn, signIn } = useAccount();
  const [input, setInput] = useState(name);
  const { state: checkState, checkNow } = useNameCheck(input);
  const state = input === takenName ? "taken" : checkState;
  const isInvalid = state === "invalid" || state === "taken";

  return (
    <FieldGroup>
      <Field data-invalid={isInvalid}>
        <FieldLabel htmlFor="input-field-username">Player name</FieldLabel>
        <div className="relative">
          <Input
            ref={ref}
            id="input-field-username"
            type="text"
            className="pr-9"
            placeholder="Enter your player name"
            autoComplete="nickname"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={16}
            enterKeyHint="go"
            aria-describedby="input-field-username-description"
            aria-invalid={isInvalid}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setName(e.target.value);
            }}
            onBlur={checkNow}
          />
          <span className="absolute top-1/2 right-3 -translate-y-1/2">
            {statusIcon(state)}
          </span>
        </div>
        <FieldDescription
          id="input-field-username-description"
          aria-live="polite"
        >
          {description(state, isSignedIn, signIn)}
        </FieldDescription>
      </Field>
    </FieldGroup>
  );
}
