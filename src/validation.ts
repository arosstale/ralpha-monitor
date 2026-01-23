/**
 * Input validation utilities
 */

import { existsSync, statSync } from "fs";
import { resolve } from "path";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

/**
 * Validate project path argument
 */
export function validateProjectPath(path: string | undefined): string {
  if (!path) {
    throw new ValidationError(
      "Project path is required. Usage: ralphy-monitor <project-path>",
    );
  }

  const resolvedPath = resolve(path);

  if (!existsSync(resolvedPath)) {
    throw new ValidationError(`Project path does not exist: ${resolvedPath}`);
  }

  const stats = statSync(resolvedPath);
  if (!stats.isDirectory()) {
    throw new ValidationError(
      `Project path is not a directory: ${resolvedPath}`,
    );
  }

  return resolvedPath;
}

/**
 * Validate URL format
 */
export function validateUrl(url: string): void {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new ValidationError(`URL must use http or https protocol: ${url}`);
    }
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError(`Invalid URL format: ${url}`);
  }
}

/**
 * Validate positive integer
 */
export function validatePositiveInteger(
  value: number,
  name: string,
): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new ValidationError(
      `${name} must be a positive integer, got: ${value}`,
    );
  }
}

/**
 * Validate environment variable
 */
export function validateEnvVar(
  name: string,
  validator: (value: string) => boolean,
  errorMessage: string,
): void {
  const value = process.env[name];
  if (value && !validator(value)) {
    throw new ValidationError(`${errorMessage}: ${value}`);
  }
}
