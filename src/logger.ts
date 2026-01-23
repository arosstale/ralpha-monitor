/**
 * Structured logging system for ralphy-monitor
 * Provides file-based logging with log levels and rotation
 */

import { writeFileSync, appendFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  FATAL = 4,
}

export interface LogEntry {
  timestamp: string;
  level: string;
  message: string;
  context?: Record<string, unknown>;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
}

export class Logger {
  private logLevel: LogLevel;
  private logDir: string;
  private logFile: string;
  private enableConsole: boolean;

  constructor(options: {
    logLevel?: LogLevel;
    logDir?: string;
    enableConsole?: boolean;
  } = {}) {
    this.logLevel = options.logLevel ?? LogLevel.INFO;
    this.logDir = options.logDir ?? join(process.cwd(), "logs");
    this.enableConsole = options.enableConsole ?? false;

    // Ensure log directory exists
    if (!existsSync(this.logDir)) {
      mkdirSync(this.logDir, { recursive: true });
    }

    // Create log file with timestamp
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    this.logFile = join(this.logDir, `ralphy-monitor-${timestamp}.log`);

    // Initialize log file
    writeFileSync(this.logFile, "");
  }

  private shouldLog(level: LogLevel): boolean {
    return level >= this.logLevel;
  }

  private formatEntry(entry: LogEntry): string {
    return JSON.stringify(entry) + "\n";
  }

  private writeLog(entry: LogEntry): void {
    try {
      appendFileSync(this.logFile, this.formatEntry(entry));
    } catch (err) {
      // Fallback to console if file write fails
      console.error("Failed to write to log file:", err);
      console.error("Log entry:", entry);
    }
  }

  private log(
    level: LogLevel,
    message: string,
    context?: Record<string, unknown>,
    error?: Error,
  ): void {
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: LogLevel[level],
      message,
      context,
    };

    if (error) {
      entry.error = {
        name: error.name,
        message: error.message,
        stack: error.stack,
      };
    }

    this.writeLog(entry);

    if (this.enableConsole) {
      const levelStr = `[${LogLevel[level]}]`;
      const msg = `${entry.timestamp} ${levelStr} ${message}`;
      if (error) {
        console.error(msg, error);
      } else if (level >= LogLevel.WARN) {
        console.warn(msg, context);
      } else {
        console.log(msg, context);
      }
    }
  }

  debug(message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.DEBUG, message, context);
  }

  info(message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.INFO, message, context);
  }

  warn(message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.WARN, message, context);
  }

  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    this.log(LogLevel.ERROR, message, context, error);
  }

  fatal(message: string, error?: Error, context?: Record<string, unknown>): void {
    this.log(LogLevel.FATAL, message, context, error);
  }

  getLogFile(): string {
    return this.logFile;
  }
}

// Singleton instance
let loggerInstance: Logger | null = null;

export function initLogger(options?: {
  logLevel?: LogLevel;
  logDir?: string;
  enableConsole?: boolean;
}): Logger {
  loggerInstance = new Logger(options);
  return loggerInstance;
}

export function getLogger(): Logger {
  if (!loggerInstance) {
    loggerInstance = new Logger();
  }
  return loggerInstance;
}
