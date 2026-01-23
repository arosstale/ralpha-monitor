# Contributing to Ralphy Monitor

Thank you for your interest in contributing! This guide will help you get started.

## Development Setup

### Prerequisites

- **Bun**: v1.0.0 or higher
- **Git**: For version control
- **Node.js**: v18+ (for LSP/tooling compatibility)

### Initial Setup

```bash
# Clone the repository
git clone https://github.com/yourusername/ralphy-monitor.git
cd ralphy-monitor

# Install dependencies
bun install

# Run tests
bun test

# Run the monitor (requires a Ralphy project)
bun monitor.tsx /path/to/ralphy/project
```

## Project Structure

```
ralphy-monitor/
├── src/
│   ├── config.ts           # Configuration management
│   ├── logger.ts           # Logging system
│   ├── validation.ts       # Input validation
│   ├── prd-parser.ts       # PRD.md parsing
│   └── process-detection.ts # Cross-platform process detection
├── tests/
│   ├── config.test.ts
│   ├── validation.test.ts
│   └── prd-parser.test.ts
├── monitor.tsx             # Main TUI application
├── package.json
├── README.md
├── ARCHITECTURE.md
├── CONTRIBUTING.md
└── TROUBLESHOOTING.md
```

## Development Workflow

### 1. Create a Feature Branch

```bash
git checkout -b feat/your-feature-name
```

Branch naming conventions:
- `feat/` - New features
- `fix/` - Bug fixes
- `refactor/` - Code refactoring
- `docs/` - Documentation updates
- `test/` - Test additions/fixes

### 2. Make Your Changes

Follow the coding standards below and ensure:
- Code is well-tested
- Documentation is updated
- Commit messages are clear

### 3. Run Tests

```bash
# Run all tests
bun test

# Run tests in watch mode
bun test --watch

# Run specific test file
bun test tests/config.test.ts
```

### 4. Commit Your Changes

Use conventional commit format:

```bash
git commit -m "feat: add support for custom config paths"
git commit -m "fix: resolve SSE reconnection issue"
git commit -m "docs: update configuration examples"
```

Commit message format:
```
<type>: <description>

[optional body]

[optional footer]
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `refactor`: Code refactoring
- `docs`: Documentation
- `test`: Tests
- `chore`: Maintenance

### 5. Push and Create PR

```bash
git push origin feat/your-feature-name
```

Then create a Pull Request on GitHub with:
- Clear description of changes
- Link to related issues
- Screenshots (if UI changes)
- Test results

## Coding Standards

### TypeScript

- **Strict mode**: All code must pass TypeScript strict checks
- **No `any`**: Use proper types or `unknown`
- **Explicit return types**: For public functions
- **Interfaces over types**: For object shapes

### Code Style

```typescript
// ✅ Good
export function parsePRD(content: string, maxRecentLogs: number = 10): ParsedPRD {
  const lines = content.split("\n");
  // ...
}

// ❌ Bad
export function parsePRD(content, maxRecentLogs = 10) {
  const lines = content.split("\n");
  // ...
}
```

### Error Handling

```typescript
// ✅ Good - Specific error handling with logging
try {
  const result = await riskyOperation();
  return result;
} catch (err) {
  logger.error(
    "Failed to perform operation",
    err instanceof Error ? err : new Error(String(err)),
    { context: "additional info" }
  );
  throw err; // or handle gracefully
}

// ❌ Bad - Silent failures
try {
  const result = await riskyOperation();
  return result;
} catch {}
```

### Logging

```typescript
// ✅ Good - Structured logging with context
logger.info("SSE connection established", { 
  url: config.dashboardUrl,
  attempt: retryCount 
});

// ❌ Bad - Unstructured logging
console.log("Connected to " + config.dashboardUrl);
```

### Testing

```typescript
// ✅ Good - Descriptive test names and assertions
test("parses multiple phases with correct task counts", () => {
  const content = `### Phase 1: Setup\n- [x] Task 1`;
  const result = parsePRD(content);
  
  expect(result.totalTasks).toBe(1);
  expect(result.completedTasks).toBe(1);
  expect(result.phases).toHaveLength(1);
});

// ❌ Bad - Vague test names
test("it works", () => {
  const result = parsePRD("test");
  expect(result).toBeTruthy();
});
```

## Testing Guidelines

### Unit Tests

- Test individual functions in isolation
- Mock external dependencies
- Cover edge cases and error conditions
- Aim for >80% code coverage

### Test Structure

```typescript
import { test, expect, describe } from "bun:test";

describe("Module Name", () => {
  test("does something specific", () => {
    // Arrange
    const input = "test data";
    
    // Act
    const result = functionUnderTest(input);
    
    // Assert
    expect(result).toBe("expected output");
  });
  
  test("handles error case", () => {
    expect(() => {
      functionUnderTest(invalidInput);
    }).toThrow(ValidationError);
  });
});
```

### Running Tests

```bash
# All tests
bun test

# Specific file
bun test tests/config.test.ts

# Watch mode
bun test --watch

# Coverage (if configured)
bun test --coverage
```

## Documentation

### Code Documentation

Use JSDoc for public APIs:

```typescript
/**
 * Parse PRD.md content and extract task progress
 * 
 * @param content - Raw PRD.md file content
 * @param maxRecentLogs - Maximum number of recent completions to track
 * @returns Parsed PRD data with task counts and phases
 */
export function parsePRD(content: string, maxRecentLogs: number = 10): ParsedPRD {
  // ...
}
```

### README Updates

When adding features:
1. Update feature list
2. Add usage examples
3. Update configuration documentation
4. Add troubleshooting entries if needed

### Architecture Documentation

For significant changes:
1. Update ARCHITECTURE.md
2. Add diagrams if helpful
3. Document design decisions
4. Explain trade-offs

## Common Tasks

### Adding a New Configuration Option

1. Update `Config` interface in `src/config.ts`
2. Add to `DEFAULT_CONFIG`
3. Add environment variable support in `loadEnvConfig()`
4. Update validation in `validateConfig()`
5. Add tests in `tests/config.test.ts`
6. Document in README.md

### Adding a New Validation Function

1. Add function to `src/validation.ts`
2. Export custom error if needed
3. Add tests in `tests/validation.test.ts`
4. Use in appropriate modules

### Adding a New Log Level

1. Update `LogLevel` enum in `src/logger.ts`
2. Add method to `Logger` class
3. Update configuration schema
4. Add tests

## Debugging

### Enable Debug Logging

```bash
LOG_LEVEL=debug bun monitor.tsx /path/to/project
```

### Check Log Files

```bash
tail -f logs/ralphy-monitor-*.log
```

### Common Issues

1. **Tests failing**: Run `bun install` to ensure dependencies are up to date
2. **TypeScript errors**: Check `tsconfig.json` and ensure strict mode is enabled
3. **Import errors**: Verify file paths and exports

## Release Process

1. Update version in `package.json`
2. Update CHANGELOG.md
3. Run full test suite
4. Create git tag: `git tag v1.0.0`
5. Push tag: `git push origin v1.0.0`
6. Create GitHub release with notes

## Getting Help

- **Issues**: Check existing issues on GitHub
- **Discussions**: Use GitHub Discussions for questions
- **Documentation**: Read ARCHITECTURE.md and TROUBLESHOOTING.md

## Code of Conduct

- Be respectful and inclusive
- Provide constructive feedback
- Focus on the code, not the person
- Help others learn and grow

## License

By contributing, you agree that your contributions will be licensed under the same license as the project.
