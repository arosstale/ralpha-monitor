# Troubleshooting Guide

Common issues and solutions for Ralphy Monitor.

## Installation Issues

### `bun: command not found`

**Problem**: Bun runtime is not installed.

**Solution**:
```bash
# Install Bun
curl -fsSL https://bun.sh/install | bash

# Verify installation
bun --version
```

### `Cannot find module` errors

**Problem**: Dependencies not installed.

**Solution**:
```bash
cd ralphy-monitor
bun install
```

## Runtime Issues

### "Project path does not exist"

**Problem**: Invalid project path provided.

**Solution**:
```bash
# Use absolute path
bun monitor.tsx /home/user/projects/my-project

# Or relative path from current directory
bun monitor.tsx ../my-project

# Verify path exists
ls /path/to/project
```

### "PRD.md not found"

**Problem**: Project doesn't have a PRD.md file.

**Solution**:
- Ensure you're monitoring a Ralphy project
- Check that PRD.md exists in the project root
- Ralphy Monitor requires PRD.md to track progress

### Dashboard shows "Disconnected" (red dot)

**Problem**: Cannot connect to dashboard API.

**Possible Causes**:
1. Dashboard API not running
2. Wrong URL configured
3. Network/firewall issues

**Solutions**:

Check if dashboard is running:
```bash
curl http://localhost:41902/api/live
```

Verify configuration:
```bash
# Check environment variable
echo $DASHBOARD_URL

# Or check config file
cat ralphy-monitor.config.json
```

Use custom URL:
```bash
DASHBOARD_URL=http://localhost:8080 bun monitor.tsx /path/to/project
```

**Note**: Monitor works without dashboard connection - you'll still see PRD progress, just no live token/tool stats.

### "No active tasks" but Ralphy is running

**Problem**: Monitor can't detect Ralphy process or git branches.

**Possible Causes**:
1. Ralphy not started with `--opencode` flag
2. Git repository not initialized
3. Process detection failed

**Solutions**:

Verify Ralphy is running:
```bash
ps aux | grep ralphy
```

Check git branches:
```bash
cd /path/to/project
git branch -a | grep ralphy
```

Enable debug logging:
```bash
LOG_LEVEL=debug bun monitor.tsx /path/to/project
tail -f logs/ralphy-monitor-*.log
```

### Incorrect ETA or task rate

**Problem**: ETA shows unrealistic values.

**Possible Causes**:
1. Monitor started before Ralphy
2. PRD.md had pre-existing completed tasks
3. Not enough data for accurate estimation

**Solutions**:
- Start monitor after starting Ralphy for accurate timing
- ETA becomes more accurate as more tasks complete
- Initial ETA may be inaccurate with <3 completed tasks

### High CPU usage

**Problem**: Monitor consuming excessive CPU.

**Possible Causes**:
1. Polling interval too low
2. Large PRD.md file
3. Many git branches

**Solutions**:

Increase polling interval:
```bash
POLLING_INTERVAL=5000 bun monitor.tsx /path/to/project
```

Or via config file:
```json
{
  "pollingInterval": 5000
}
```

### Monitor crashes or freezes

**Problem**: TUI becomes unresponsive.

**Solutions**:

1. Check logs for errors:
```bash
tail -f logs/ralphy-monitor-*.log
```

2. Verify project path is valid:
```bash
ls -la /path/to/project
```

3. Try with debug logging:
```bash
LOG_LEVEL=debug ENABLE_CONSOLE_LOGS=true bun monitor.tsx /path/to/project
```

4. Check for file permission issues:
```bash
# Ensure you can read PRD.md
cat /path/to/project/PRD.md

# Ensure you can write logs
ls -la logs/
```

## Configuration Issues

### "Invalid configuration" error

**Problem**: Configuration file has syntax errors or invalid values.

**Solutions**:

Validate JSON syntax:
```bash
# Check for syntax errors
cat ralphy-monitor.config.json | jq .
```

Check configuration values:
```json
{
  "dashboardUrl": "http://localhost:41902",
  "pollingInterval": 2000,
  "reconnectDelay": 5000,
  "logging": {
    "level": "info",
    "dir": "./logs",
    "enableConsole": false
  }
}
```

Common mistakes:
- `pollingInterval` must be positive integer
- `dashboardUrl` must be valid HTTP/HTTPS URL
- `logging.level` must be one of: debug, info, warn, error, fatal

### Environment variables not working

**Problem**: Environment variables ignored.

**Solution**:

Environment variables have highest precedence. Verify they're set:
```bash
# Check current environment
env | grep -E '(DASHBOARD_URL|LOG_LEVEL|POLLING_INTERVAL)'

# Set for current session
export DASHBOARD_URL=http://localhost:8080
export LOG_LEVEL=debug

# Or inline
DASHBOARD_URL=http://localhost:8080 bun monitor.tsx /path/to/project
```

## Display Issues

### UI elements overlapping or misaligned

**Problem**: Terminal too small or font issues.

**Solutions**:
- Resize terminal to at least 120x30 characters
- Use monospace font
- Try different terminal emulator

### Colors not showing

**Problem**: Terminal doesn't support colors.

**Solutions**:
- Use modern terminal (iTerm2, Windows Terminal, Alacritty)
- Check `TERM` environment variable:
```bash
echo $TERM
# Should be xterm-256color or similar
```

### Unicode characters showing as boxes

**Problem**: Terminal doesn't support UTF-8.

**Solutions**:
- Enable UTF-8 in terminal settings
- Set locale:
```bash
export LANG=en_US.UTF-8
export LC_ALL=en_US.UTF-8
```

## Platform-Specific Issues

### Windows: Process detection not working

**Problem**: `wmic` command not available or failing.

**Solutions**:
- Ensure running in Command Prompt or PowerShell (not Git Bash)
- Run as Administrator if permission issues
- Check Windows Management Instrumentation service is running

### macOS: Permission denied errors

**Problem**: macOS security restrictions.

**Solutions**:
- Grant Terminal full disk access in System Preferences > Security & Privacy
- Check file permissions:
```bash
ls -la /path/to/project
```

### Linux: `ps` command not found

**Problem**: Minimal Linux installation without procps.

**Solution**:
```bash
# Debian/Ubuntu
sudo apt-get install procps

# RHEL/CentOS
sudo yum install procps-ng

# Arch
sudo pacman -S procps-ng
```

## Performance Issues

### Slow startup

**Possible Causes**:
1. Large PRD.md file
2. Many git branches
3. Slow disk I/O

**Solutions**:
- Use SSD for project directory
- Clean up old git branches
- Reduce polling interval if needed

### Memory usage growing over time

**Problem**: Memory leak.

**Solutions**:
- Restart monitor periodically for long runs
- Report issue with logs and reproduction steps
- Check for large log files:
```bash
du -sh logs/
```

## Logging and Debugging

### Enable debug logging

```bash
LOG_LEVEL=debug ENABLE_CONSOLE_LOGS=true bun monitor.tsx /path/to/project
```

### Check log files

```bash
# View latest log
tail -f logs/ralphy-monitor-*.log

# Search for errors
grep -i error logs/ralphy-monitor-*.log

# View specific log level
grep '"level":"ERROR"' logs/ralphy-monitor-*.log | jq .
```

### Common log messages

**"SSE connection error, will retry"**
- Dashboard API not reachable
- Normal if dashboard not running
- Monitor will auto-reconnect when available

**"Failed to detect Ralphy start time"**
- Ralphy not running or not started with `--opencode`
- Monitor will use its own start time as fallback

**"Failed to parse PRD file"**
- PRD.md has invalid format
- Check for syntax errors in PRD.md

## Getting Help

If you're still experiencing issues:

1. **Check logs**: Enable debug logging and review log files
2. **Search issues**: Check GitHub issues for similar problems
3. **Create issue**: Provide:
   - Operating system and version
   - Bun version (`bun --version`)
   - Error messages from logs
   - Steps to reproduce
   - Configuration (redact sensitive info)

### Useful diagnostic commands

```bash
# System info
uname -a
bun --version

# Check project structure
ls -la /path/to/project

# Verify git repo
cd /path/to/project && git status

# Check Ralphy process
ps aux | grep ralphy

# Test dashboard connection
curl -v http://localhost:41902/api/live

# View configuration
cat ralphy-monitor.config.json

# Check logs
tail -100 logs/ralphy-monitor-*.log
```

## Known Limitations

1. **Single project monitoring**: Can only monitor one project at a time
2. **Local dashboard only**: SSE connection assumes localhost by default
3. **PRD.md format**: Requires specific format with `### Phase N:` headers
4. **Git dependency**: Branch detection requires git repository
5. **Process detection**: May not work in containerized environments

## FAQ

**Q: Can I monitor multiple projects simultaneously?**
A: Not currently. Run multiple monitor instances in separate terminals.

**Q: Does monitor work without internet?**
A: Yes, all features work offline. Dashboard API is typically local.

**Q: Can I customize the UI colors/layout?**
A: Not currently. UI customization is planned for future releases.

**Q: How accurate is the cost estimation?**
A: Costs are estimates based on configured model prices. Actual costs may vary.

**Q: Can I export the progress data?**
A: Not currently. Log files contain all data in JSON format for manual export.

**Q: Does monitor affect Ralphy's performance?**
A: No, monitor is read-only and uses minimal resources (<1% CPU, ~50MB RAM).
