import type { EmailIngestAccount } from "@omnipaper/database/schema";
import { UnreadableMessageError } from "../errors";

type PostAction = EmailIngestAccount["postAction"];

// Deleting is the one post action that can lose data, so it only runs when every attachment of
// the mail is in the library. Anything left behind keeps the mail, marked seen instead.
export function resolvePostAction(input: {
  postAction: PostAction;
  inLibrary: number;
  leftBehind: number;
}): PostAction {
  if (input.postAction !== "delete") {
    return input.postAction;
  }

  return input.inLibrary > 0 && input.leftBehind === 0 ? "delete" : "mark_seen";
}

export const MAX_MESSAGE_ATTEMPTS = 3;

// Everything is worth another poll except a mail we can't parse.
export function resolveFailureStatus(input: {
  err: unknown;
  attempts: number;
}): "retrying" | "failed" {
  if (input.err instanceof UnreadableMessageError || input.attempts >= MAX_MESSAGE_ATTEMPTS) {
    return "failed";
  }

  return "retrying";
}
