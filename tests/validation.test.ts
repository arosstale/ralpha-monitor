import { test, expect, describe } from "bun:test";
import {
  validateProjectPath,
  validateUrl,
  validatePositiveInteger,
  ValidationError,
} from "../src/validation";
import { mkdirSync, rmdirSync, writeFileSync, unlinkSync } from "fs";
import { join } from "path";

const TEST_DIR = join(process.cwd(), "test-temp-validation");

describe("Validation", () => {
  test("validateProjectPath accepts valid directory", () => {
    mkdirSync(TEST_DIR, { recursive: true });
    
    const result = validateProjectPath(TEST_DIR);
    expect(result).toBe(TEST_DIR);
    
    rmdirSync(TEST_DIR);
  });

  test("validateProjectPath throws for non-existent path", () => {
    expect(() => {
      validateProjectPath("/non/existent/path");
    }).toThrow(ValidationError);
  });

  test("validateProjectPath throws for file instead of directory", () => {
    const testFile = join(process.cwd(), "test-file.txt");
    writeFileSync(testFile, "test");
    
    expect(() => {
      validateProjectPath(testFile);
    }).toThrow(ValidationError);
    
    unlinkSync(testFile);
  });

  test("validateProjectPath throws for undefined", () => {
    expect(() => {
      validateProjectPath(undefined);
    }).toThrow(ValidationError);
  });

  test("validateUrl accepts valid URLs", () => {
    expect(() => validateUrl("http://localhost:3000")).not.toThrow();
    expect(() => validateUrl("https://example.com")).not.toThrow();
    expect(() => validateUrl("http://192.168.1.1:8080")).not.toThrow();
  });

  test("validateUrl throws for invalid URLs", () => {
    expect(() => validateUrl("not-a-url")).toThrow(ValidationError);
    expect(() => validateUrl("ftp://invalid")).toThrow(ValidationError);
    expect(() => validateUrl("")).toThrow(ValidationError);
  });

  test("validatePositiveInteger accepts positive integers", () => {
    expect(() => validatePositiveInteger(1, "test")).not.toThrow();
    expect(() => validatePositiveInteger(100, "test")).not.toThrow();
    expect(() => validatePositiveInteger(999999, "test")).not.toThrow();
  });

  test("validatePositiveInteger throws for non-positive", () => {
    expect(() => validatePositiveInteger(0, "test")).toThrow(ValidationError);
    expect(() => validatePositiveInteger(-1, "test")).toThrow(ValidationError);
    expect(() => validatePositiveInteger(-100, "test")).toThrow(ValidationError);
  });

  test("validatePositiveInteger throws for non-integers", () => {
    expect(() => validatePositiveInteger(1.5, "test")).toThrow(ValidationError);
    expect(() => validatePositiveInteger(NaN, "test")).toThrow(ValidationError);
  });
});
