const fs = require('fs/promises');
const fsSync = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

const CONFIG_DIR = path.join(os.homedir(), '.config', 'omni-brave');
const CREDENTIALS_FILE = path.join(CONFIG_DIR, 'credentials.json');

/**
 * Read saved credentials. Returns null if not configured.
 */
async function readCredentials() {
  try {
    const raw = await fs.readFile(CREDENTIALS_FILE, 'utf-8');
    // Ensure file has restrictive permissions
    try {
      await fs.chmod(CREDENTIALS_FILE, 0o600);
    } catch {
      // Ignore chmod errors
    }
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Save credentials to disk with restrictive permissions (0o600 - owner read/write only).
 */
async function writeCredentials(credentials) {
  await fs.mkdir(CONFIG_DIR, { recursive: true });
  await fs.writeFile(CREDENTIALS_FILE, JSON.stringify(credentials, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
}

/**
 * Detect Brave browser path based on platform.
 */
function detectBravePath() {
  const platform = process.platform;

  const paths = {
    darwin: [
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Brave Browser Nightly.app/Contents/MacOS/Brave Browser Nightly',
      '/Applications/Brave Browser Beta.app/Contents/MacOS/Brave Browser Beta',
    ],
    win32: [
      'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      'C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      process.env.LOCALAPPDATA + '\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    ],
    linux: [
      '/usr/bin/brave',
      '/usr/bin/brave-browser',
      '/usr/bin/brave-browser-stable',
      '/snap/bin/brave',
      '/var/lib/flatpak/exports/bin/com.brave.Browser',
    ],
  };

  // Check predefined paths
  for (const testPath of paths[platform] || []) {
    if (testPath && fsSync.existsSync(testPath)) {
      return testPath;
    }
  }

  // Try which command on Unix-like systems
  if (platform !== 'win32') {
    try {
      const result = execSync('which brave brave-browser 2>/dev/null').toString().trim().split('\n')[0];
      if (result) return result;
    } catch {
      // Fall through
    }
  }

  // Try where command on Windows
  if (platform === 'win32') {
    try {
      const result = execSync('where brave 2>nul').toString().trim().split('\n')[0];
      if (result) return result;
    } catch {
      // Fall through
    }
  }

  return null;
}

/**
 * Validate Brave Search API key by making a test request.
 */
async function validateApiKey(apiKey) {
  try {
    const res = await fetch('https://api.search.brave.com/res/v1/web/search?q=test&count=1', {
      headers: {
        'X-Subscription-Token': apiKey,
        'Accept': 'application/json',
      },
    });

    if (res.status === 401) {
      return { valid: false, error: 'Invalid API key' };
    }

    if (!res.ok) {
      return { valid: false, error: `API error: ${res.status}` };
    }

    return { valid: true };
  } catch (err) {
    return { valid: false, error: `Connection error: ${err.message}` };
  }
}

/**
 * Get credentials with fallback values.
 */
async function getCredentials() {
  const creds = await readCredentials();
  if (!creds) {
    return {
      searchApiKey: null,
      browserPath: detectBravePath(),
    };
  }

  return {
    searchApiKey: creds.searchApiKey || null,
    browserPath: creds.browserPath || detectBravePath(),
  };
}

/**
 * Require API key or throw error.
 */
async function requireApiKey() {
  const creds = await getCredentials();
  if (!creds.searchApiKey) {
    throw new Error(
      'No Brave Search API key configured. Run BraveConnect with your API key from https://api.search.brave.com/'
    );
  }
  return creds.searchApiKey;
}

/**
 * Require browser path or throw error.
 */
async function requireBrowserPath() {
  const creds = await getCredentials();
  if (!creds.browserPath) {
    throw new Error(
      'Brave browser not found. Install Brave from https://brave.com/download/ or run BraveConnect with the browser path.'
    );
  }
  return creds.browserPath;
}

/**
 * Redact API key for display.
 */
function redactApiKey(key) {
  if (!key || key.length <= 8) return '****';
  return `${key.substring(0, 4)}${'*'.repeat(key.length - 8)}${key.slice(-4)}`;
}

module.exports = {
  readCredentials,
  writeCredentials,
  detectBravePath,
  validateApiKey,
  getCredentials,
  requireApiKey,
  requireBrowserPath,
  redactApiKey,
};
