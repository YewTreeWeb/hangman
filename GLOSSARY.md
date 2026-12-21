# Glossary

## Powers

**Power**
A one-off aid the player can use during a game to help guess the word.

**Phone a Friend**
A Power available on easy and medium difficulty. The player starts a Call with a Friend and asks about the current word. The game hides it while a Call can't work (Kev's key is missing, or Kev, the chat model or the Call storage is down).

**Friend**
The character the player talks to during a Call. Each Call gets a Friend with a randomly chosen voice, and the Friend goes by that voice's name. A Friend may know the word or may be wrong about it. Either way it stays consistent for the whole Call.
_Avoid_: bot, agent, AI

**Decoy**
The wrong word a Friend believes is the answer when the Friend doesn't know the real word. It comes from the same category and is the same length where possible.

**Call**
One conversation between the player and a Friend. A game allows one Call. The round timer is paused while a Call is open. A Call ends with a Hang-up.

**Hang-up**
The end of a Call. The player can hang up, or the Friend can. The Friend hangs up, with an in-character excuse, when the player is rude or reaches the Message Limit.

**Message Limit**
The most messages the player can send in one Call: 10.

**No Answer**
A Call that could not connect, although Phone a Friend was offered (a service failed after the game last checked). The Power is not used up.

**Connection lost**
A message the Friend never replied to, because the reply failed or took too long. The Call stays open, the message does not count towards the Message Limit, and the player can send it again.

## Development

**Proper fix**
A change that removes the cause of a problem, so the code is actually better and the check or bug that exposed it is satisfied as a result.

**Workaround**
A change that makes a symptom or a failing check go away without removing its cause, such as moving code to slip under a limit, loosening a rule, suppressing a warning or skipping a test. Workarounds are not allowed.
_Avoid_: quick fix, hack
