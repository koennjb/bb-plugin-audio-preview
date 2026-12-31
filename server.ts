import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import {
  locate,
  previewUrl,
  revealPath,
  type FileLocation,
  type Lookups,
} from "./lib/locate.ts";

// The longest bb allows; the player asks for a new link when one runs out.
const LINK_TTL_MS = 60 * 60 * 1000;

const file = z.object({
  path: z.string().min(1),
  source: z.object({
    kind: z.enum(["host", "thread-storage", "workspace"]),
    threadId: z.string().nullable(),
    environmentId: z.string().nullable(),
    projectId: z.string().nullable(),
    experimental_hostId: z.string().optional(),
  }),
});

export const rpcContract = defineRpcContract({
  link: {
    input: file,
    output: z.object({ url: z.string(), canReveal: z.boolean() }),
  },
  reveal: { input: file, output: z.null() },
});

export default async function plugin(bb: BbPluginApi) {
  const lookups: Lookups = {
    environment: (environmentId) => bb.sdk.environments.get({ environmentId }),
    threadEnvironmentId: async (threadId) =>
      (await bb.sdk.threads.get({ threadId })).environmentId,
    threadStorage: (threadId) => bb.sdk.threads.storageLocation({ threadId }),
    projectSources: async (projectId) =>
      (await bb.sdk.projects.get({ projectId })).sources,
  };

  const finderPath = async (location: FileLocation) =>
    revealPath(
      location,
      (await bb.sdk.system.config()).primaryHostId,
      process.platform,
    );

  bb.rpc.register(rpcContract, {
    link: async ({ path, source }) => {
      const location = await locate(path, source, lookups);
      const { baseUrl } = await bb.sdk.files.createPreview({
        hostId: location.hostId,
        rootPath: location.rootPath,
        ttlMs: LINK_TTL_MS,
      });
      return {
        url: previewUrl(baseUrl, location.filePath),
        canReveal: (await finderPath(location)) !== null,
      };
    },
    reveal: async ({ path, source }) => {
      const target = await finderPath(await locate(path, source, lookups));
      if (!target) throw new Error("This file isn't on the bb server's Mac.");
      await promisify(execFile)("open", ["-R", target]);
      return null;
    },
  });
}
