# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-01-22

### Added - Production-Ready Release

#### Core Infrastructure
- **Configuration System**: Multi-source configuration loading (env vars, config files, defaults)
- **Logging System**: Structured JSON logging with file persistence and log levels
- **Validation Layer**: Comprehensive input validation with custom error types
- **Cross-platform Support**: Process detection for Linux, macOS, and Windows

#### Features
- **Real-time Monitoring**: Live task progress tracking from PRD.md
- **SSE Integration**: Live event streaming from dashboard API with auto-reconnection
- **Token Tracking**: Real-time LLM token usage and cost estimation
- **Tool Activity**: Live feed of tool calls and agent actions
- **Phase Breakdown**: Visual progress bars per phase
- **ETA Calculation**: Smart time estimates based on completion rate
- **Active Agent Detection**: Shows which agents are currently working

#### Testing & Quality
- **Unit Tests**: Comprehensive test coverage for core modules
- **Test Framework**: Bun test integration with 21 passing tests
- **Type Safety**: Full TypeScript strict mode compliance
- **Error Handling**: Proper error handling with logging (no silent failures)

#### Documentation
- **README.md**: Comprehensive usage guide with examples
- **ARCHITECTURE.md**: Detailed system design documentation
- **CONTRIBUTING.md**: Development setup and contribution guidelines
- **TROUBLESHOOTING.md**: Common issues and solutions guide

#### Security
- **Input Validation**: All user inputs validated
- **Safe Command Execution**: No command injection vulnerabilities
- **Secure Logging**: Structured logs prevent log injection

### Changed
- Refactored monolithic `monitor.tsx` into modular architecture
- Replaced hardcoded configuration with flexible config system
- Improved error messages with context and suggestions
- Enhanced UI with better visual hierarchy

### Fixed
- Command injection vulnerability in process detection
- Silent error handling (empty catch blocks)
- Platform-specific process detection issues
- SSE reconnection reliability

### Security
- Fixed potential command injection in `ps` usage
- Added URL validation for dashboard endpoint
- Implemented safe path handling

## [0.2.0] - 2026-01-20

### Added
- Live token and cost tracking
- Tool activity monitoring
- Recent completions log

### Changed
- Improved UI layout and colors
- Better timing accuracy

### Fixed
- ETA calculation edge cases

## [0.1.0] - 2026-01-18

### Added
- Initial TUI dashboard
- PRD.md parsing
- Git branch detection
- Basic progress tracking
- Phase breakdown display

---

## Version History

- **1.0.0** (2026-01-22): Production-ready release with comprehensive infrastructure
- **0.2.0** (2026-01-20): Live tracking features
- **0.1.0** (2026-01-18): Initial release

## Upgrade Guide

### Upgrading to 1.0.0

**Breaking Changes**: None - fully backward compatible

**New Features**:
1. Configuration files now supported
2. Structured logging available
3. Cross-platform process detection

**Migration Steps**:
```bash
# Update dependencies
bun install

# Run tests to verify
bun test

# Optional: Create config file
cat > ralphy-monitor.config.json <<EOF
{
  "logging": {
    "level": "info",
    "dir": "./logs"
  }
}
EOF
```

**Configuration Migration**:
- Old: Environment variables only
- New: Config files + environment variables (env vars take precedence)

No action required - existing environment variable usage continues to work.

## Future Releases

### Planned for 1.1.0
- Multi-project monitoring
- Historical data tracking
- Alert notifications

### Planned for 1.2.0
- Web UI alternative
- Progress report export
- Custom themes

### Planned for 2.0.0
- Plugin system
- Remote monitoring
- Distributed architecture

---

For detailed changes, see [commit history](https://github.com/yourusername/ralphy-monitor/commits/main).
