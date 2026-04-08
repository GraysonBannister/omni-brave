# Omni Brave

An [Omni Code](https://github.com/GraysonBannister/omni-code) add-on for integrating Brave Browser AI capabilities: Brave Search API for AI-powered web search, browser automation, and Leo AI chat.

## Features

- **BraveSearch** - AI-powered web search via Brave Search API with summaries
- **BraveBrowser** - Launch and control Brave browser for visual testing and screenshots
- **BraveLeo** - Chat with Brave's built-in Leo AI assistant (privacy-focused, runs locally)

## Prerequisites

1. **Brave Browser** - Install from [brave.com](https://brave.com/download/)
2. **Brave Search API Key** (optional) - Get from [api.search.brave.com](https://api.search.brave.com/)
3. **Playwright** (optional) - Required for browser automation and Leo chat:
   ```bash
   npm install playwright-core
   npx playwright install chromium
   ```

## Setup

### 1. Configure the addon

```
Connect to Brave with my API key BSAxxxxx...
```

Or let it auto-detect the browser:

```
Connect to Brave
```

### 2. Get Brave Search API Key (optional)

1. Go to [api.search.brave.com](https://api.search.brave.com/)
2. Sign up for an API key (free tier available)
3. Run `BraveConnect` with your key

**Note:** You can use BraveBrowser and BraveLeo without an API key.

## Tools

### `BraveConnect`

Configure Brave Search API key and browser path.

```
Connect to Brave with API key BSAxxxxx...
Connect to Brave with browser path /Applications/Brave Browser.app/Contents/MacOS/Brave Browser
```

### `BraveSearch`

AI-powered web search with optional freshness filters.

```
Search for "best javascript frameworks 2025" using Brave
Search for "AI news" with freshness past week
Search for "react tutorials" and get 15 results
```

**Freshness options:**
- `pd` = past day
- `pw` = past week
- `pm` = past month
- `py` = past year

### `BraveBrowser`

Launch and control Brave browser.

```
Launch Brave browser
Navigate to https://example.com in Brave
Take a screenshot with Brave browser
Get page content from Brave
Close Brave browser
```

### `BraveLeo`

Chat with Brave's Leo AI assistant.

```
Ask Leo "explain quantum computing"
Ask Leo to summarize this article https://example.com/article
Chat with Leo about programming best practices
```

**About Leo AI:**
- Privacy-focused (processes data locally in browser)
- No account required
- Multiple models available (Claude, Llama, Mixtral)
- Built directly into Brave browser

## Architecture

```
Omni Code Agent
    │
    ├─ BraveSearch ────── Brave Search API (api.search.brave.com)
    │
    ├─ BraveBrowser ────── Playwright ────── Brave Browser
    │
    └─ BraveLeo ────────── Playwright ────── Brave Browser (Leo UI)
```

## Security

- **API Key** stored in `~/.config/omni-brave/credentials.json` with 0o600 permissions
- **Browser control** requires `dangerous` permission level (user approval required)
- **Leo AI** runs locally in browser for privacy (no data sent to external servers)
- API key never shown in full — only `BSAxxxx...xxxx` format in confirmations

## Comparison with Existing Tools

| Omni Code Built-in | Omni Brave | Difference |
|-------------------|------------|-----------|
| SearchWeb (DuckDuckGo) | BraveSearch | AI summaries, freshness filters, API key auth |
| Browser (Puppeteer) | BraveBrowser | Targets Brave specifically, uses Playwright |
| N/A | BraveLeo | New - Brave's built-in AI assistant |

## Limitations

- **BraveSearch** requires API key (free tier has limits)
- **BraveBrowser/Leo** require Playwright to be installed
- **Leo chat** uses browser automation (no official API available)
- **Browser path** auto-detection works on standard installs; custom paths need manual config

## License

MIT
