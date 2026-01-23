import { existsSync, mkdirSync, writeFileSync, readFileSync } from "fs";
import { join } from "path";
import { homedir } from "os";

const OPENCODE_PLUGIN_DIR = join(homedir(), ".config", "opencode", "plugin");
const TOKEN_TRACKER_PATH = join(OPENCODE_PLUGIN_DIR, "token-tracker.ts");
const TOKEN_TRACKER_CONFIG_PATH = join(OPENCODE_PLUGIN_DIR, "token-tracker.json");

const TOKEN_TRACKER_CONFIG = {
  apiUrl: "http://localhost:41902/api/ingest",
  apiKey: "",
};

export async function runInit(): Promise<void> {
  console.log("🚀 Initializing ralphy-monitor...\n");

  if (!existsSync(OPENCODE_PLUGIN_DIR)) {
    console.log("❌ OpenCode plugin directory not found");
    console.log(`   Expected: ${OPENCODE_PLUGIN_DIR}`);
    console.log("\n💡 Make sure OpenCode is installed first:");
    console.log("   https://github.com/opencode-ai/opencode\n");
    process.exit(1);
  }

  console.log("✓ OpenCode plugin directory found");

  const pluginExists = existsSync(TOKEN_TRACKER_PATH);
  const configExists = existsSync(TOKEN_TRACKER_CONFIG_PATH);

  if (pluginExists) {
    console.log("⚠️  token-tracker.ts already exists");
    
    const existingContent = readFileSync(TOKEN_TRACKER_PATH, "utf-8");
    if (existingContent.includes("TokenTrackerPlugin")) {
      console.log("   Looks like a valid token-tracker plugin");
      console.log("   Skipping plugin installation...");
    } else {
      console.log("   File exists but doesn't look like token-tracker");
      console.log("   Please remove it manually if you want to reinstall");
      process.exit(1);
    }
  } else {
    console.log("⚠️  token-tracker.ts not found in OpenCode plugins");
    console.log("   This plugin should be installed by OpenCode by default");
    console.log("\n💡 If you're using a custom OpenCode setup, you may need to:");
    console.log("   1. Check if token-tracker is in a different location");
    console.log("   2. Install it manually from OpenCode repository");
    console.log("   3. Or copy it from another OpenCode installation\n");
  }

  if (configExists) {
    console.log("⚠️  token-tracker.json already exists");
    
    try {
      const existingConfig = JSON.parse(readFileSync(TOKEN_TRACKER_CONFIG_PATH, "utf-8"));
      
      if (existingConfig.apiUrl === TOKEN_TRACKER_CONFIG.apiUrl) {
        console.log("   Configuration is already correct");
        console.log(`   API URL: ${existingConfig.apiUrl}`);
      } else {
        console.log(`   Current API URL: ${existingConfig.apiUrl}`);
        console.log(`   Expected API URL: ${TOKEN_TRACKER_CONFIG.apiUrl}`);
        console.log("\n   Update manually if needed:");
        console.log(`   ${TOKEN_TRACKER_CONFIG_PATH}`);
      }
    } catch (err) {
      console.log("   Failed to parse existing config");
      console.log("   You may need to fix it manually");
    }
  } else {
    console.log("📝 Creating token-tracker.json...");
    
    try {
      writeFileSync(
        TOKEN_TRACKER_CONFIG_PATH,
        JSON.stringify(TOKEN_TRACKER_CONFIG, null, 2),
        "utf-8"
      );
      console.log("✓ Configuration created");
      console.log(`   Location: ${TOKEN_TRACKER_CONFIG_PATH}`);
      console.log(`   API URL: ${TOKEN_TRACKER_CONFIG.apiUrl}`);
    } catch (err) {
      console.log("❌ Failed to create configuration");
      console.log(`   Error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }
  }

  console.log("\n🔍 Testing connectivity...");
  
  try {
    const response = await fetch("http://localhost:41902/health", {
      signal: AbortSignal.timeout(2000),
    });
    
    if (response.ok) {
      const data = await response.json() as { status: string; events: number; subscribers: number };
      console.log("✓ Embedded server is running");
      console.log(`   Status: ${data.status}`);
      console.log(`   Events: ${data.events}`);
      console.log(`   Subscribers: ${data.subscribers}`);
    } else {
      console.log("⚠️  Server responded but not healthy");
      console.log(`   Status: ${response.status}`);
    }
  } catch (err) {
    console.log("⚠️  Could not connect to embedded server");
    console.log("   This is normal if ralphy-monitor is not running");
    console.log("   The server will start automatically when you run ralphy-monitor");
  }

  console.log("\n✅ Initialization complete!\n");
  console.log("📚 Next steps:");
  console.log("   1. Start ralphy-monitor:");
  console.log("      ralphy-monitor /path/to/project");
  console.log("\n   2. Start Ralphy with OpenCode:");
  console.log("      ralphy --opencode --prd PRD.md");
  console.log("\n   3. Watch real-time updates in the monitor!");
  console.log("\n💡 Tip: Check logs if you don't see updates:");
  console.log("   tail -f logs/ralphy-monitor-*.log\n");
}
