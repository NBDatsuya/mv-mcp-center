// SPDX-License-Identifier: Apache-2.0
// Copyright 2025 Zhipei Xu.
// 1MCP v0.41.0 (34440c802872f5f8bc3d6cb05c78e2a382b8ef09), src/config/configWatcher.ts
// Modified by MV MCP Center: Injected debounce settings through the loader, removed logger calls and localized watchPath import.
import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';



import { resolveWatchPath } from './watchPath.ts';

interface ConfigLoader {
  debounceMs?: number;
  getConfigFilePath: () => string;
  checkFileModified: () => boolean;
  isReloadEnabled: () => boolean;
  getRuntimeEnvFilePath: () => string;
  checkRuntimeEnvModified: () => boolean;
}

export class ConfigWatcher extends EventEmitter {
  private configWatcher: fs.FSWatcher | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private configFilePath: string;
  private loader: ConfigLoader;

  constructor(configFilePath: string, loader: ConfigLoader) {
    super();
    this.configFilePath = configFilePath;
    this.loader = loader;
  }

  public startWatching(): void {
    if (!this.loader.isReloadEnabled()) {

      return;
    }

    if (this.configWatcher) {

      return;
    }

    try {
      const configDir = path.dirname(this.configFilePath);
      const configFileName = path.basename(this.configFilePath);
      const runtimeEnvFileName = path.basename(this.loader.getRuntimeEnvFilePath());

      // Verify directory exists before watching
      if (!fs.existsSync(configDir)) {
        throw new Error(`Configuration directory does not exist: ${configDir}`);
      }

      const watchedDir = resolveWatchPath(configDir);
      this.configWatcher = fs.watch(watchedDir, (eventType: fs.WatchEventType, filename: string | null) => {
        this.handleWatchEvent(eventType, filename, configDir, configFileName, runtimeEnvFileName);
      });
      this.configWatcher.on('error', (error) => {

        this.startPolling({ closeWatcher: true });
      });
      this.startPolling();

    } catch (_error) {

      this.startPolling({ closeWatcher: true });
    }
  }

  public stopWatching(): void {
    this.configWatcher?.close();
    this.configWatcher = null;


    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  private handleWatchEvent(
    eventType: fs.WatchEventType,
    filename: string | null,
    configDir: string,
    configFileName: string,
    runtimeEnvFileName: string,
  ): void {


    const isConfigFileEvent = filename === configFileName;
    const isRuntimeEnvEvent = filename === runtimeEnvFileName && this.loader.checkRuntimeEnvModified();

    if (
      isConfigFileEvent ||
      isRuntimeEnvEvent ||
      this.loader.checkFileModified() ||
      this.loader.checkRuntimeEnvModified()
    ) {

      this.debouncedReloadConfig();
    }
  }

  private startPolling(options: { closeWatcher?: boolean } = {}): void {
    if (this.pollTimer) {
      return;
    }

    if (options.closeWatcher) {
      this.configWatcher?.close();
      this.configWatcher = null;
    }

    this.pollTimer = setInterval(() => {
      if (this.loader.checkFileModified() || this.loader.checkRuntimeEnvModified()) {

        this.debouncedReloadConfig();
      }
    }, 1000);
  }

  private debouncedReloadConfig(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    const debounceDelayMs = this.loader.debounceMs ?? 500;

    this.debounceTimer = setTimeout(() => {

      this.emit('reload');
      this.debounceTimer = null;
    }, debounceDelayMs);
  }
}
