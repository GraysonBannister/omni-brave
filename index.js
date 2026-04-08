const { braveSearch, extractAiSummary } = require('./lib/api');
const { readCredentials, writeCredentials, detectBravePath, validateApiKey, getCredentials, requireApiKey, redactApiKey } = require('./lib/credentials');
const { formatSearchResults, formatBrowserAction } = require('./lib/formatters');
const { executeAction, isPlaywrightAvailable, closeBrowser } = require('./lib/browser');
const { chatWithLeo } = require('./lib/leo-automation');

module.exports = {
  name: 'Omni Brave',
  version: '1.0.0',

  activate(context) {

    // ─── Tool 1: BraveConnect ────────────────────────────────────────────────

    context.registerTool({
      name: 'BraveConnect',
      description: 'Configure Brave Browser and Search API. Provide your Brave Search API key from https://api.search.brave.com/ and optionally specify the Brave browser path.',
      permissionLevel: 'safe',
      category: 'network',

      inputSchema: {
        type: 'object',
        properties: {
          search_api_key: {
            type: 'string',
            description: 'Brave Search API key from https://api.search.brave.com/',
          },
          browser_path: {
            type: 'string',
            description: 'Path to Brave browser executable (auto-detected if not provided)',
          },
        },
      },

      validate() {
        return null;
      },

      async execute(input, toolContext) {
        const creds = (await readCredentials()) || {};
        let updated = [];
        let errors = [];

        // Validate and save API key if provided
        if (input.search_api_key) {
          const validation = await validateApiKey(input.search_api_key);
          if (validation.valid) {
            creds.searchApiKey = input.search_api_key;
            updated.push(`Search API key: ${redactApiKey(input.search_api_key)}`);
          } else {
            errors.push(`API key validation failed: ${validation.error}`);
          }
        }

        // Set browser path if provided or auto-detect
        if (input.browser_path) {
          creds.browserPath = input.browser_path;
          updated.push(`Browser path: ${input.browser_path}`);
        } else if (!creds.browserPath) {
          const detectedPath = detectBravePath();
          if (detectedPath) {
            creds.browserPath = detectedPath;
            updated.push(`Browser auto-detected: ${detectedPath}`);
          } else {
            errors.push('Brave browser not found. Install from https://brave.com/download/ or provide browser_path.');
          }
        }

        // Save credentials
        if (updated.length > 0) {
          await writeCredentials(creds);
        }

        if (errors.length > 0) {
          return {
            content: `## Configuration Issues\n\n${errors.join('\n')}${updated.length > 0 ? '\n\n## Successfully Configured\n\n' + updated.join('\n') : ''}`,
            isError: errors.length > 0 && updated.length === 0,
          };
        }

        return {
          content: `## Brave Configuration Updated\n\n${updated.join('\n')}\n\nAll set! You can now use:\n- BraveSearch for AI-powered web search\n- BraveBrowser to control the Brave browser\n- BraveLeo to chat with Leo AI`,
          metadata: { updated },
        };
      },
    });

    // ─── Tool 2: BraveSearch ─────────────────────────────────────────────────

    context.registerTool({
      name: 'BraveSearch',
      description: 'Search the web using Brave Search API with AI-powered summaries. Get web results with optional AI summary of key information.',
      permissionLevel: 'moderate',
      category: 'network',

      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Search query',
          },
          count: {
            type: 'number',
            description: 'Number of results (default: 10, max: 20)',
          },
          freshness: {
            type: 'string',
            enum: ['pd', 'pw', 'pm', 'py'],
            description: 'Filter by freshness: pd=past day, pw=past week, pm=past month, py=past year',
          },
          extra_snippets: {
            type: 'boolean',
            description: 'Include extra snippets for more context (default: false)',
          },
        },
        required: ['query'],
      },

      validate(input) {
        if (!input.query || typeof input.query !== 'string') {
          return 'query is required and must be a string';
        }
        return null;
      },

      async execute(input, toolContext) {
        try {
          const apiKey = await requireApiKey();

          const results = await braveSearch(apiKey, input.query, {
            count: Math.min(input.count || 10, 20),
            freshness: input.freshness,
            extra_snippets: input.extra_snippets,
          });

          const formatted = formatSearchResults(results, input.query, {
            includeSummary: true,
          });

          return {
            content: formatted,
            metadata: {
              query: input.query,
              resultsCount: results.web?.results?.length || 0,
              hasAiSummary: !!extractAiSummary(results),
            },
          };
        } catch (err) {
          return {
            content: `Search failed: ${err.message}`,
            isError: true,
          };
        }
      },
    });

    // ─── Tool 3: BraveBrowser ────────────────────────────────────────────────

    context.registerTool({
      name: 'BraveBrowser',
      description: 'Launch and control the Brave browser. Actions: launch (start browser), navigate (go to URL), screenshot (capture page), content (extract text/HTML), close (shutdown browser). Note: Requires Playwright to be installed.',
      permissionLevel: 'dangerous',
      category: 'execute',

      inputSchema: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['launch', 'navigate', 'screenshot', 'content', 'close'],
            description: 'Action to perform: launch, navigate, screenshot, content, close',
          },
          url: {
            type: 'string',
            description: 'URL to navigate to (for navigate action)',
          },
          full_page: {
            type: 'boolean',
            description: 'Capture full page screenshot (default: true)',
          },
          headless: {
            type: 'boolean',
            description: 'Run in headless mode without GUI (default: false)',
          },
          format: {
            type: 'string',
            enum: ['text', 'html'],
            description: 'Content format: text or html (for content action, default: text)',
          },
        },
        required: ['action'],
      },

      validate(input) {
        if (!['launch', 'navigate', 'screenshot', 'content', 'close'].includes(input.action)) {
          return 'action must be one of: launch, navigate, screenshot, content, close';
        }
        if (input.action === 'navigate' && !input.url) {
          return 'url is required for navigate action';
        }
        return null;
      },

      async execute(input, toolContext) {
        try {
          // Check Playwright availability first
          const playwrightAvailable = await isPlaywrightAvailable();
          if (!playwrightAvailable) {
            return {
              content: 'Playwright is not installed. Install it with:\n\nnpm install playwright-core\nnpx playwright install chromium\n\nOr use the BraveSearch tool instead for web search.',
              isError: true,
            };
          }

          const result = await executeAction(input.action, {
            url: input.url,
            full_page: input.full_page,
            headless: input.headless,
            format: input.format,
          });

          // Handle screenshot with image block
          if (input.action === 'screenshot' && result.base64) {
            return {
              content: `Screenshot captured: ${result.title || 'page'} (${result.sizeKB}KB)`,
              contentBlocks: [{
                type: 'image',
                source: {
                  type: 'base64',
                  mediaType: 'image/png',
                  data: result.base64,
                },
              }],
              metadata: {
                url: result.url,
                title: result.title,
                sizeKB: result.sizeKB,
              },
            };
          }

          // Handle content extraction
          if (input.action === 'content') {
            return {
              content: `## Page Content: ${result.title}\n\nURL: ${result.url}\n\n---\n\n${result.content}`,
              metadata: {
                url: result.url,
                title: result.title,
                length: result.length,
                format: input.format || 'text',
              },
            };
          }

          return {
            content: formatBrowserAction(input.action, result),
            metadata: result,
          };
        } catch (err) {
          return {
            content: `Browser action failed: ${err.message}`,
            isError: true,
          };
        }
      },
    });

    // ─── Tool 4: BraveLeo ──────────────────────────────────────────────────

    context.registerTool({
      name: 'BraveLeo',
      description: 'Chat with Brave Leo AI assistant. Leo is Brave\'s built-in AI that runs locally in the browser for privacy. Requires Brave browser and Playwright.',
      permissionLevel: 'dangerous',
      category: 'network',

      inputSchema: {
        type: 'object',
        properties: {
          message: {
            type: 'string',
            description: 'Message to send to Leo AI',
          },
          new_conversation: {
            type: 'boolean',
            description: 'Start a new conversation (clear previous context)',
          },
        },
        required: ['message'],
      },

      validate(input) {
        if (!input.message || typeof input.message !== 'string') {
          return 'message is required and must be a string';
        }
        return null;
      },

      async execute(input, toolContext) {
        try {
          // Check Playwright availability
          const playwrightAvailable = await isPlaywrightAvailable();
          if (!playwrightAvailable) {
            return {
              content: 'Playwright is not installed. Install it with:\n\nnpm install playwright-core\nnpx playwright install chromium',
              isError: true,
            };
          }

          const result = await chatWithLeo(input.message, {
            new_conversation: input.new_conversation,
          });

          return {
            content: `## Leo AI Response\n\n**Your message:** ${result.message}\n\n---\n\n${result.response}`,
            metadata: {
              message: result.message,
              model: result.model,
            },
          };
        } catch (err) {
          return {
            content: `Leo chat failed: ${err.message}\n\nMake sure:\n1. Brave browser is installed and configured (run BraveConnect)\n2. Leo AI is enabled in Brave Settings > Leo AI\n3. Playwright is installed (npm install playwright-core)`,
            isError: true,
          };
        }
      },
    });

  },

  deactivate() {
    // Cleanup browser instance on deactivation
    closeBrowser().catch(() => {});
  },
};
