import { join } from "node:path";
import type { PluginFileOpenerSource } from "@get-bb/plugin-sdk";

/** Where a file's bytes live: a folder on one of bb's machines, and the path inside it. */
export type FileLocation = {
  hostId: string | undefined;
  rootPath: string;
  filePath: string;
};

export type Lookups = {
  environment(id: string): Promise<{ hostId: string; path: string | null }>;
  threadEnvironmentId(threadId: string): Promise<string | null>;
  threadStorage(
    threadId: string,
  ): Promise<{ hostId: string; storageRootPath: string }>;
  projectSources(
    projectId: string,
  ): Promise<{ hostId: string; path: string; isDefault: boolean }[]>;
};

export async function locate(
  path: string,
  source: PluginFileOpenerSource,
  lookups: Lookups,
): Promise<FileLocation> {
  const hostId = source.experimental_hostId;

  if (source.kind === "thread-storage") {
    if (!source.threadId) throw new Error("This file has no thread.");
    const storage = await lookups.threadStorage(source.threadId);
    return {
      hostId: storage.hostId,
      rootPath: storage.storageRootPath,
      filePath: path,
    };
  }

  if (source.kind === "host") {
    const slash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
    const environmentId =
      source.environmentId ??
      (source.threadId
        ? await lookups.threadEnvironmentId(source.threadId)
        : null);
    return {
      hostId:
        hostId ??
        (environmentId
          ? (await lookups.environment(environmentId)).hostId
          : undefined),
      // The separator stays on the root so that "/" and "C:\" remain valid.
      rootPath: path.slice(0, slash + 1),
      filePath: path.slice(slash + 1),
    };
  }

  if (source.environmentId && !hostId) {
    const environment = await lookups.environment(source.environmentId);
    if (!environment.path) throw new Error("This workspace has no folder yet.");
    return {
      hostId: environment.hostId,
      rootPath: environment.path,
      filePath: path,
    };
  }

  if (!source.projectId) throw new Error("This file has no workspace.");
  const sources = await lookups.projectSources(source.projectId);
  const folder = sources.find((candidate) =>
    hostId ? candidate.hostId === hostId : candidate.isDefault,
  );
  if (!folder) throw new Error("The project has no folder on that machine.");
  return { hostId: folder.hostId, rootPath: folder.path, filePath: path };
}

/** The path Finder on the bb server's Mac can show, or null if it can't. */
export function revealPath(
  { hostId, rootPath, filePath }: FileLocation,
  primaryHostId: string | null,
  platform: string,
): string | null {
  const onServer = hostId === undefined || hostId === primaryHostId;
  return onServer && platform === "darwin" ? join(rootPath, filePath) : null;
}

export function previewUrl(baseUrl: string, filePath: string): string {
  const segments = filePath.split(/[/\\]/).map(encodeURIComponent);
  return `${baseUrl}/${segments.join("/")}`;
}
