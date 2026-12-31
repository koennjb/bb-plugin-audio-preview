import { useCallback, useEffect, useRef, useState } from "react";
import {
  definePluginApp,
  useRpc,
  type PluginFileOpenerProps,
} from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";

const EXTENSIONS = [
  "mp3",
  "m4a",
  "aac",
  "wav",
  "ogg",
  "oga",
  "opus",
  "flac",
  "weba",
];

type AudioFile = { url: string; size: number | null; canReveal: boolean };

// Finder opens on the server's Mac, so only offer it to a browser running there.
const ON_SERVER = ["localhost", "127.0.0.1", "[::1]"].includes(
  window.location.hostname,
);

function formatSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(0)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

function AudioPreview({ path, source }: PluginFileOpenerProps) {
  const rpc = useRpc<typeof rpcContract>();
  const [file, setFile] = useState<AudioFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const resumeAt = useRef(0);
  const played = useRef(false);
  const name = path.split(/[/\\]/).pop() ?? path;
  // bb hands over a new `source` object on every render.
  const sourceKey = JSON.stringify(source);

  const load = useCallback(async () => {
    setError(null);
    setReady(false);
    try {
      const { url, canReveal } = await rpc.call("link", {
        path,
        source: JSON.parse(sourceKey),
      });
      const head = await fetch(url, { method: "HEAD" });
      if (!head.ok) {
        throw new Error(
          head.status === 404 ? "File not found." : `HTTP ${head.status}`,
        );
      }
      const length = head.headers.get("content-length");
      setFile({
        url,
        canReveal,
        size: length === null ? null : Number(length),
      });
    } catch (cause) {
      setFile(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [rpc, path, sourceKey]);

  useEffect(() => {
    resumeAt.current = 0;
    played.current = false;
    setFile(null);
    void load();
  }, [load]);

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center overflow-y-auto p-4">
      <div className="box-border flex w-full max-w-md flex-col gap-3 rounded-lg border border-border bg-card p-4">
        <div className="min-w-0">
          <p className="break-words text-sm font-medium text-foreground">
            {name}
          </p>
          {file?.size != null ? (
            <p className="text-xs text-muted-foreground">
              {formatSize(file.size)}
            </p>
          ) : null}
        </div>
        {file ? (
          <audio
            key={file.url}
            className="w-full"
            src={file.url}
            controls
            preload="metadata"
            onLoadedMetadata={(event) => {
              event.currentTarget.currentTime = resumeAt.current;
              setReady(true);
            }}
            onTimeUpdate={(event) => {
              resumeAt.current = event.currentTarget.currentTime;
            }}
            onPlaying={() => {
              played.current = true;
            }}
            onError={() => {
              // A link that played and then failed has most likely expired.
              if (played.current) {
                played.current = false;
                void load();
              } else {
                setError("This file can't be played on this device.");
              }
            }}
          />
        ) : null}
        {error ? (
          <div role="alert" className="flex flex-col items-start gap-2">
            <p className="text-sm text-destructive">{error}</p>
            <button
              type="button"
              className="text-sm text-foreground underline"
              onClick={() => void load()}
            >
              Try again
            </button>
          </div>
        ) : !ready ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading audio…
          </p>
        ) : null}
        {file ? (
          <div className="flex gap-4 text-sm text-muted-foreground">
            <a className="underline" href={file.url} download={name}>
              Download
            </a>
            {ON_SERVER && file.canReveal ? (
              <button
                type="button"
                className="underline"
                onClick={() => {
                  rpc
                    .call("reveal", { path, source })
                    .catch((cause: Error) => setError(cause.message));
                }}
              >
                Show in Finder
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.fileOpener({
    id: "player",
    title: "Audio player",
    extensions: EXTENSIONS,
    component: AudioPreview,
  });
});
