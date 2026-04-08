const { launchBrowser, getBrowser, closeBrowser } = require('./browser');

const LEO_URL = 'brave://leo-ai';
const LEO_SIDEBAR_URL = 'brave://settings/leo-ai';

/**
 * Check if Leo AI is available in this Brave browser.
 */
async function isLeoAvailable() {
  try {
    const { page } = await getBrowser();
    await page.goto(LEO_URL);

    // Check if Leo interface loads
    const hasLeo = await page.evaluate(() => {
      return document.querySelector('leo-chat-ui') !== null ||
             document.querySelector('[data-testid*="leo"]') !== null ||
             document.querySelector('textarea[placeholder*="Leo"]') !== null ||
             document.querySelector('textarea[placeholder*="message"]') !== null;
    });

    return hasLeo;
  } catch (err) {
    return false;
  }
}

/**
 * Chat with Leo AI via browser automation.
 * Since Leo has no API, we use the browser interface.
 */
async function chatWithLeo(message, options = {}) {
  const { page, isNew } = await getBrowser();

  try {
    // Navigate to Leo AI
    if (page.url() !== LEO_URL && !page.url().includes('leo-ai')) {
      await page.goto(LEO_URL);
      // Wait for page to load
      await page.waitForLoadState('networkidle');
    }

    // Handle initial setup if this is a new conversation
    if (isNew || options.new_conversation) {
      // Look for "New conversation" or "Start new chat" button
      const newChatSelectors = [
        'button:has-text("New chat")',
        'button:has-text("New conversation")',
        '[data-testid="new-conversation-button"]',
        'button >> text=/new conversation/i',
      ];

      for (const selector of newChatSelectors) {
        try {
          const button = await page.$(selector);
          if (button) {
            await button.click();
            await page.waitForTimeout(500);
            break;
          }
        } catch {
          // Try next selector
        }
      }
    }

    // Wait for the chat input to be available
    const inputSelectors = [
      'leo-chat-ui::shadow-dom textarea',
      'textarea[placeholder*="message"]',
      'textarea[placeholder*="Leo"]',
      'textarea[placeholder*="Ask"]',
      '[data-testid*="chat-input"]',
      'input[type="text"]',
      'div[contenteditable="true"]',
      '.chat-input',
      'textarea',
    ];

    let inputElement = null;
    for (const selector of inputSelectors) {
      try {
        inputElement = await page.waitForSelector(selector, { timeout: 5000 });
        if (inputElement) break;
      } catch {
        // Try next selector
      }
    }

    if (!inputElement) {
      throw new Error(
        'Could not find Leo chat input. Make sure Brave Leo is enabled.\n' +
        'Enable it at: brave://settings/leo-ai'
      );
    }

    // Type the message
    const isContentEditable = await inputElement.evaluate(el =>
      el.getAttribute('contenteditable') === 'true'
    );

    if (isContentEditable) {
      await inputElement.fill(message);
    } else {
      await inputElement.fill(message);
    }

    // Submit the message (Enter key or click send button)
    const sendButtonSelectors = [
      'button[type="submit"]',
      'button:has-text("Send")',
      'button[aria-label*="send"]',
      '[data-testid*="send-button"]',
      '.send-button',
    ];

    let sent = false;
    for (const selector of sendButtonSelectors) {
      try {
        const sendButton = await page.$(selector);
        if (sendButton) {
          await sendButton.click();
          sent = true;
          break;
        }
      } catch {
        // Try next
      }
    }

    if (!sent) {
      // Press Enter as fallback
      await inputElement.press('Enter');
    }

    // Wait for response
    await page.waitForTimeout(2000); // Initial wait for processing

    // Wait for response to complete (look for loading indicator to disappear or response to appear)
    const responseSelectors = [
      'leo-chat-ui::shadow-dom .message.bot:last-child',
      '.message.bot:last-child',
      '[data-testid*="bot-message"]:last-child',
      '.response:last-child',
      '.chat-message.bot:last-child',
    ];

    // Wait for response with timeout
    let responseElement = null;
    const startTime = Date.now();
    const maxWait = 60000; // 60 second timeout for AI response

    while (Date.now() - startTime < maxWait) {
      for (const selector of responseSelectors) {
        try {
          const el = await page.$(selector);
          if (el) {
            // Check if still loading
            const isLoading = await el.evaluate(el => {
              return el.textContent.includes('...') ||
                     el.querySelector('.loading') !== null ||
                     el.querySelector('.spinner') !== null;
            });

            if (!isLoading) {
              responseElement = el;
              break;
            }
          }
        } catch {
          // Continue
        }
      }

      if (responseElement) break;
      await page.waitForTimeout(1000);
    }

    if (!responseElement) {
      throw new Error('Leo did not respond within 60 seconds. The AI service may be busy.');
    }

    // Extract response text
    let response = '';

    try {
      // Try to get clean text from the response element
      response = await responseElement.evaluate(el => {
        // Remove any action buttons or metadata
        const clone = el.cloneNode(true);
        const buttons = clone.querySelectorAll('button, .actions, .feedback');
        buttons.forEach(btn => btn.remove());
        return clone.textContent.trim();
      });
    } catch {
      // Fallback to simple text extraction
      response = await responseElement.textContent() || '';
    }

    // Clean up the response
    response = response
      .replace(/^Leo\s*/i, '')
      .replace(/^AI\s*/i, '')
      .trim();

    return {
      message,
      response,
      model: options.model || 'default',
    };

  } catch (err) {
    throw new Error(`Leo AI chat failed: ${err.message}`);
  }
}

/**
 * Summarize a webpage using Leo AI.
 */
async function summarizeWithLeo(url) {
  const { page } = await getBrowser();

  // Navigate to the URL first
  await page.goto(url);
  await page.waitForLoadState('networkidle');

  // Open Leo sidebar if not already open
  // Try to find and click the Leo sidebar button
  const sidebarSelectors = [
    'button[aria-label*="Leo"]',
    'button:has-text("Leo")',
    '[data-testid*="leo-sidebar"]',
    '.leo-button',
  ];

  let sidebarOpened = false;
  for (const selector of sidebarSelectors) {
    try {
      const btn = await page.$(selector);
      if (btn) {
        await btn.click();
        sidebarOpened = true;
        await page.waitForTimeout(1000);
        break;
      }
    } catch {
      // Continue
    }
  }

  // If sidebar button not found, try direct URL
  if (!sidebarOpened) {
    // Leo might not be available or sidebar can't be opened
    throw new Error(
      'Could not open Leo sidebar.\n' +
      'Make sure Brave Leo is enabled in Settings > Leo AI'
    );
  }

  // Now use the sidebar to ask for summary
  return chatWithLeo('Please summarize this page for me.', { new_conversation: true });
}

module.exports = {
  isLeoAvailable,
  chatWithLeo,
  summarizeWithLeo,
};
