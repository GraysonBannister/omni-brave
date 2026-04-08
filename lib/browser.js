const { requireBrowserPath } = require('./credentials');

let playwright = null;
let browserInstance = null;
let pageInstance = null;

/**
 * Try to load Playwright. Returns null if not installed.
 */
async function loadPlaywright() {
  if (playwright) return playwright;
  try {
    playwright = await import('playwright-core');
    return playwright;
  } catch {
    return null;
  }
}

/**
 * Check if Playwright is available.
 */
async function isPlaywrightAvailable() {
  const pw = await loadPlaywright();
  return pw !== null;
}

/**
 * Launch Brave browser.
 */
async function launchBrowser(headless = false) {
  const pw = await loadPlaywright();
  if (!pw) {
    throw new Error(
      'Playwright is not installed. Install it with: npm install playwright-core\n\n' +
      'Or for system-wide install: npm install -g playwright-core && npx playwright install chromium'
    );
  }

  const browserPath = await requireBrowserPath();

  if (browserInstance) {
    return { browser: browserInstance, page: pageInstance, isNew: false };
  }

  const browser = await pw.chromium.launch({
    executablePath: browserPath,
    headless,
    args: [
      '--disable-blink-features=AutomationControlled',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--disable-gpu',
    ],
  });

  browserInstance = browser;

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });

  const page = await context.newPage();
  pageInstance = page;

  // Handle cleanup on process exit
  const cleanup = () => {
    if (browserInstance) {
      browserInstance.close().catch(() => {});
      browserInstance = null;
      pageInstance = null;
    }
  };

  process.on('exit', cleanup);
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  return { browser, page, isNew: true };
}

/**
 * Get existing browser instance or create new one.
 */
async function getBrowser() {
  if (browserInstance && pageInstance) {
    return { browser: browserInstance, page: pageInstance, isNew: false };
  }
  return launchBrowser(false);
}

/**
 * Navigate to a URL.
 */
async function navigate(url, waitUntil = 'networkidle') {
  const { page } = await getBrowser();

  const waitOptions = {
    waitUntil: waitUntil === 'load' ? 'load' : 'networkidle',
    timeout: 30000,
  };

  const response = await page.goto(url, waitOptions);

  return {
    url: page.url(),
    title: await page.title(),
    status: response?.status() || 0,
  };
}

/**
 * Take a screenshot.
 */
async function screenshot(fullPage = true) {
  const { page } = await getBrowser();

  const buffer = await page.screenshot({
    fullPage,
    type: 'png',
  });

  const base64 = buffer.toString('base64');
  const sizeKB = (buffer.length / 1024).toFixed(1);

  return {
    base64,
    sizeKB,
    title: await page.title(),
    url: page.url(),
  };
}

/**
 * Get page content.
 */
async function getContent(format = 'text') {
  const { page } = await getBrowser();

  if (format === 'html') {
    const html = await page.content();
    return {
      content: html.length > 50000 ? html.substring(0, 50000) + '\n\n[truncated...]' : html,
      length: html.length,
      title: await page.title(),
    };
  }

  // Extract text content
  const text = await page.evaluate(() => {
    // Get visible text only
    return document.body.innerText;
  });

  return {
    content: text.length > 50000 ? text.substring(0, 50000) + '\n\n[truncated...]' : text,
    length: text.length,
    title: await page.title(),
  };
}

/**
 * Close the browser.
 */
async function closeBrowser() {
  if (browserInstance) {
    await browserInstance.close();
    browserInstance = null;
    pageInstance = null;
  }
}

/**
 * Execute action on browser.
 */
async function executeAction(action, options = {}) {
  switch (action) {
    case 'launch':
      const { browser, headless } = await launchBrowser(options.headless);
      return { success: true, action: 'launch', headless };

    case 'navigate':
      if (!options.url) throw new Error('url is required for navigate action');
      const navResult = await navigate(options.url, options.wait_until);
      return { success: true, action: 'navigate', ...navResult };

    case 'screenshot':
      const screenshotResult = await screenshot(options.full_page !== false);
      return { success: true, action: 'screenshot', ...screenshotResult };

    case 'content':
      const contentResult = await getContent(options.format || 'text');
      return { success: true, action: 'content', ...contentResult };

    case 'close':
      await closeBrowser();
      return { success: true, action: 'close' };

    default:
      throw new Error(`Unknown action: ${action}`);
  }
}

module.exports = {
  loadPlaywright,
  isPlaywrightAvailable,
  launchBrowser,
  getBrowser,
  navigate,
  screenshot,
  getContent,
  closeBrowser,
  executeAction,
};
