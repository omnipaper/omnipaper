import { describe, expect, it } from "bun:test";
import { UnreadableMessageError } from "../errors";
import {
  MAX_MESSAGE_ATTEMPTS,
  resolveFailureStatus,
  resolvePostAction,
} from "./email-ingest-policy";

describe("resolvePostAction", () => {
  it("deletes a mail whose attachments are all in the library", () => {
    expect(resolvePostAction({ postAction: "delete", inLibrary: 2, leftBehind: 0 })).toBe("delete");
  });

  it("keeps a mail with an attachment that was not ingested", () => {
    expect(resolvePostAction({ postAction: "delete", inLibrary: 1, leftBehind: 1 })).toBe(
      "mark_seen",
    );
  });

  it("keeps a mail nothing was ingested from", () => {
    expect(resolvePostAction({ postAction: "delete", inLibrary: 0, leftBehind: 0 })).toBe(
      "mark_seen",
    );
  });

  it("leaves the other post actions alone", () => {
    expect(resolvePostAction({ postAction: "none", inLibrary: 0, leftBehind: 3 })).toBe("none");
    expect(resolvePostAction({ postAction: "mark_seen", inLibrary: 0, leftBehind: 3 })).toBe(
      "mark_seen",
    );
  });
});

describe("resolveFailureStatus", () => {
  it("retries an unknown failure", () => {
    expect(resolveFailureStatus({ err: new Error("socket hang up"), attempts: 1 })).toBe(
      "retrying",
    );
  });

  it("gives up at the attempt cap", () => {
    expect(
      resolveFailureStatus({ err: new Error("socket hang up"), attempts: MAX_MESSAGE_ATTEMPTS }),
    ).toBe("failed");
  });

  it("never retries a mail that can't be parsed", () => {
    expect(
      resolveFailureStatus({ err: new UnreadableMessageError(new Error("bad MIME")), attempts: 1 }),
    ).toBe("failed");
  });
});
