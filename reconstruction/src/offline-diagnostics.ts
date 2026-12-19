export type OfflineDiagnosticLevel = 'debug' | 'info' | 'warn' | 'error';

export interface OfflineDiagnosticRecord {
  timestamp: string;
  scope: string;
  stage: string;
  level: OfflineDiagnosticLevel;
  message: string;
  code?: string;
  details?: Record<string, unknown>;
}

export interface OfflineDiagnosticSink {
  debug?: (...args: unknown[]) => void;
  info?: (...args: unknown[]) => void;
  warn?: (...args: unknown[]) => void;
  error?: (...args: unknown[]) => void;
}

export class OfflineError extends Error {
  code: string;
  stage: string;
  details: Record<string, unknown>;
  cause: unknown;

  constructor(
    code: string,
    message: string,
    details: Record<string, unknown> = {},
    stage = 'offline',
    cause: unknown = undefined,
  ) {
    super(message);
    this.name = 'OfflineError';
    this.code = code;
    this.stage = stage;
    this.details = details;
    this.cause = cause;
  }
}

export function isOfflineError(error: unknown): error is OfflineError {
  return error instanceof OfflineError;
}

export function errorDetails(error: unknown): {
  name: string;
  message: string;
  code?: string;
  stage?: string;
  stack?: string;
  details?: Record<string, unknown>;
  cause?: unknown;
} {
  if (error instanceof OfflineError) {
    return {
      name: error.name,
      message: error.message,
      code: error.code,
      stage: error.stage,
      stack: error.stack,
      details: error.details,
      cause: error.cause,
    };
  }
  if (error instanceof Error) {
    const record: Record<string, unknown> = {
      name: error.name,
      message: error.message,
      stack: error.stack,
    };
    const candidate = error as unknown as Record<string, unknown>;
    if (typeof candidate.code === 'string' || typeof candidate.code === 'number') {
      record.code = candidate.code;
    }
    if (candidate.details && typeof candidate.details === 'object') {
      record.details = candidate.details;
    }
    return record as {
      name: string;
      message: string;
      code?: string;
      stack?: string;
      details?: Record<string, unknown>;
    };
  }
  return {
    name: typeof error,
    message: String(error),
  };
}

function safeConsole(): OfflineDiagnosticSink {
  const target = (globalThis as any).console;
  if (!target) {
    return {};
  }
  return {
    debug: typeof target.debug === 'function' ? target.debug.bind(target) : undefined,
    info: typeof target.info === 'function' ? target.info.bind(target) : undefined,
    warn: typeof target.warn === 'function' ? target.warn.bind(target) : undefined,
    error: typeof target.error === 'function' ? target.error.bind(target) : undefined,
  };
}

export class OfflineDiagnostics {
  scope: string;
  sink: OfflineDiagnosticSink;
  records: OfflineDiagnosticRecord[];
  maxRecords: number;
  enabled: boolean;

  constructor(options: {
    scope?: string;
    sink?: OfflineDiagnosticSink | null;
    maxRecords?: number;
    enabled?: boolean;
  } = {}) {
    this.scope = options.scope ?? 'MBAACC offline';
    this.sink = options.sink === null ? {} : (options.sink ?? safeConsole());
    this.records = [];
    this.maxRecords = Math.max(1, options.maxRecords ?? 400);
    this.enabled = options.enabled !== false;
  }

  private push(
    level: OfflineDiagnosticLevel,
    stage: string,
    message: string,
    details?: Record<string, unknown>,
    code?: string,
  ): OfflineDiagnosticRecord {
    const record: OfflineDiagnosticRecord = {
      timestamp: new Date().toISOString(),
      scope: this.scope,
      stage,
      level,
      message,
      ...(code ? { code } : {}),
      ...(details ? { details } : {}),
    };
    this.records.push(record);
    if (this.records.length > this.maxRecords) {
      this.records.splice(0, this.records.length - this.maxRecords);
    }
    if (this.enabled) {
      const method = this.sink[level] ?? this.sink.info ?? this.sink.debug;
      if (method) {
        const payload: Record<string, unknown> = {
          stage,
          ...(code ? { code } : {}),
          ...(details ?? {}),
          timestamp: record.timestamp,
        };
        method(`[${this.scope}] ${stage}: ${message}`, payload);
      }
    }
    return record;
  }

  debug(stage: string, message: string, details?: Record<string, unknown>): OfflineDiagnosticRecord {
    return this.push('debug', stage, message, details);
  }

  info(stage: string, message: string, details?: Record<string, unknown>): OfflineDiagnosticRecord {
    return this.push('info', stage, message, details);
  }

  warn(stage: string, message: string, details?: Record<string, unknown>, code?: string): OfflineDiagnosticRecord {
    return this.push('warn', stage, message, details, code);
  }

  error(stage: string, error: unknown, context: Record<string, unknown> = {}): OfflineDiagnosticRecord {
    const described = errorDetails(error);
    return this.push(
      'error',
      stage,
      `${described.code ? `[${described.code}] ` : ''}${described.message}`,
      {
        error: described,
        context,
      },
      described.code,
    );
  }

  assert(
    condition: unknown,
    code: string,
    message: string,
    details: Record<string, unknown> = {},
    stage = 'assertion',
  ): void {
    if (condition) {
      return;
    }
    const error = new OfflineError(code, message, details, stage);
    this.error(stage, error, details);
    throw error;
  }

  assertEqual(
    actual: unknown,
    expected: unknown,
    code: string,
    message: string,
    details: Record<string, unknown> = {},
    stage = 'assertion',
  ): void {
    this.assert(
      Object.is(actual, expected),
      code,
      message,
      { ...details, expected, actual },
      stage,
    );
  }

  assertInteger(
    value: unknown,
    minimum: number,
    maximum: number,
    code: string,
    message: string,
    details: Record<string, unknown> = {},
    stage = 'assertion',
  ): asserts value is number {
    this.assert(
      Number.isSafeInteger(value) && (value as number) >= minimum && (value as number) <= maximum,
      code,
      message,
      { ...details, value, minimum, maximum },
      stage,
    );
  }

  snapshot(): OfflineDiagnosticRecord[] {
    return this.records.map((record) => ({ ...record }));
  }
}

export async function collectOfflineEnvironmentDiagnostics(): Promise<Record<string, unknown>> {
  const result: Record<string, unknown> = {};
  const global = globalThis as any;
  const navigatorObject = global.navigator;
  try {
    result.userAgent = navigatorObject?.userAgent ?? null;
    result.platform = navigatorObject?.platform ?? null;
    result.language = navigatorObject?.language ?? null;
    result.online = navigatorObject?.onLine ?? null;
    result.hardwareConcurrency = navigatorObject?.hardwareConcurrency ?? null;
    result.deviceMemory = navigatorObject?.deviceMemory ?? null;
  } catch (error) {
    result.navigatorError = errorDetails(error);
  }
  try {
    result.url = global.location?.href ?? null;
    result.origin = global.location?.origin ?? null;
    result.secureContext = global.isSecureContext ?? null;
    result.crossOriginIsolated = global.crossOriginIsolated ?? null;
  } catch (error) {
    result.locationError = errorDetails(error);
  }
  try {
    result.screen = {
      width: global.screen?.width ?? null,
      height: global.screen?.height ?? null,
      availWidth: global.screen?.availWidth ?? null,
      availHeight: global.screen?.availHeight ?? null,
      devicePixelRatio: global.devicePixelRatio ?? null,
    };
  } catch (error) {
    result.screenError = errorDetails(error);
  }
  try {
    const connection = navigatorObject?.connection;
    if (connection) {
      result.network = {
        effectiveType: connection.effectiveType ?? null,
        downlink: connection.downlink ?? null,
        rtt: connection.rtt ?? null,
        saveData: connection.saveData ?? null,
      };
    }
  } catch (error) {
    result.networkError = errorDetails(error);
  }
  try {
    result.capabilities = {
      serviceWorker: typeof navigatorObject?.serviceWorker !== 'undefined',
      caches: typeof global.caches !== 'undefined',
      indexedDB: typeof global.indexedDB !== 'undefined',
      storageManager: Boolean(navigatorObject?.storage),
      opfs: typeof navigatorObject?.storage?.getDirectory === 'function',
      fileSystemAccessPicker: typeof global.showDirectoryPicker === 'function',
      cryptoSubtle: Boolean(global.crypto?.subtle?.digest),
      worker: typeof global.Worker === 'function',
      webAssembly: typeof global.WebAssembly !== 'undefined',
      webgpu: Boolean(navigatorObject?.gpu),
      audioContext: typeof global.AudioContext === 'function' || typeof global.webkitAudioContext === 'function',
      navigatorLocks: Boolean(navigatorObject?.locks?.request),
      fileSystemAccess: typeof global.showDirectoryPicker === 'function' || typeof global.showOpenFilePicker === 'function',
      canvas2d: Boolean(global.document?.createElement),
    };
  } catch (error) {
    result.capabilityError = errorDetails(error);
  }
  try {
    if (navigatorObject?.storage?.estimate) {
      const estimate = await navigatorObject.storage.estimate();
      result.storageEstimate = {
        usage: estimate.usage ?? null,
        quota: estimate.quota ?? null,
        percentUsed: typeof estimate.quota === 'number' && estimate.quota > 0 && typeof estimate.usage === 'number'
          ? Math.round((estimate.usage / estimate.quota) * 10000) / 100
          : null,
      };
    }
    if (navigatorObject?.storage?.persisted) {
      result.storagePersisted = await navigatorObject.storage.persisted();
    }
  } catch (error) {
    result.storageError = errorDetails(error);
  }
  try {
    const documentObject = global.document;
    if (documentObject?.createElement) {
      const canvas = documentObject.createElement('canvas');
      const gl2 = canvas.getContext('webgl2');
      const gl = gl2 ?? canvas.getContext('webgl');
      result.webgl = gl
        ? {
            version: gl2 ? 2 : 1,
            vendor: gl.getParameter(gl.VENDOR),
            renderer: gl.getParameter(gl.RENDERER),
            maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
            maxTextureImageUnits: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),
            softwareRenderer: /(?:swiftshader|llvmpipe|software|basic render)/i.test(
              String(gl.getParameter(gl.RENDERER) ?? ''),
            ),
          }
        : null;
    }
  } catch (error) {
    result.webglError = errorDetails(error);
  }
  try {
    const memory = (global.performance as any)?.memory;
    if (memory) {
      result.performanceMemory = {
        usedJSHeapSize: memory.usedJSHeapSize ?? null,
        totalJSHeapSize: memory.totalJSHeapSize ?? null,
        jsHeapSizeLimit: memory.jsHeapSizeLimit ?? null,
      };
    }
  } catch (error) {
    result.performanceMemoryError = errorDetails(error);
  }
  return result;
}
