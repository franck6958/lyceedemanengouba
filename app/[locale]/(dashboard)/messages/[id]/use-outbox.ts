import { useCallback, useRef, useState } from "react";
import type { AttachmentError } from "@/lib/attachments";
import { postMessage } from "../actions";
import { FileError, type LocalFile, uploadFile } from "@/lib/prepare-file";

export type OutboxMessage = {
  id: string;
  body: string;
  files: LocalFile[];
  createdAt: Date;
  state: "sending" | "failed";
  error: AttachmentError | "send_failed" | null;
};

/** Messages on their way: shown at once, and kept when sending fails. */
export function useOutbox(threadId: string) {
  const [outbox, setOutbox] = useState<OutboxMessage[]>([]);
  /** Files already on the server: a second try does not send them again. */
  const uploaded = useRef(new Map<string, string>());

  const patch = useCallback(
    (id: string, change: Partial<OutboxMessage>) =>
      setOutbox((all) =>
        all.map((m) => (m.id === id ? { ...m, ...change } : m))
      ),
    []
  );

  const deliver = useCallback(
    async ({ id, body, files }: OutboxMessage) => {
      try {
        const attachmentIds: string[] = [];
        for (const file of files) {
          const known = uploaded.current.get(file.key);
          const fileId = known ?? (await uploadFile(threadId, file));
          uploaded.current.set(file.key, fileId);
          attachmentIds.push(fileId);
        }
        const result = await postMessage({
          id,
          thread_id: threadId,
          body,
          attachment_ids: attachmentIds,
        });
        if (result.error) patch(id, { state: "failed", error: "send_failed" });
        // On success, the message comes back with the page under the same id.
      } catch (error) {
        patch(id, {
          state: "failed",
          error: error instanceof FileError ? error.code : "send_failed",
        });
      }
    },
    [patch, threadId]
  );

  const send = useCallback(
    (body: string, files: LocalFile[]) => {
      const message: OutboxMessage = {
        id: crypto.randomUUID(),
        body,
        files,
        createdAt: new Date(),
        state: "sending",
        error: null,
      };
      setOutbox((all) => [...all, message]);
      void deliver(message);
    },
    [deliver]
  );

  const retry = useCallback(
    (message: OutboxMessage) => {
      patch(message.id, { state: "sending", error: null });
      void deliver(message);
    },
    [deliver, patch]
  );

  const discard = useCallback(
    (id: string) => setOutbox((all) => all.filter((m) => m.id !== id)),
    []
  );

  return { outbox, send, retry, discard };
}
