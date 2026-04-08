const BASE_URL = 'https://api.search.brave.com/res/v1';
const REQUEST_TIMEOUT_MS = 30000;

/**
 * Make an authenticated request to the Brave Search API.
 */
async function braveSearch(apiKey, query, options = {}) {
  const params = new URLSearchParams({
    q: query,
    count: String(Math.min(options.count || 10, 20)),
  });

  if (options.freshness) {
    params.append('freshness', options.freshness);
  }
  if (options.extra_snippets) {
    params.append('extra_snippets', 'true');
  }
  if (options.offset) {
    params.append('offset', String(options.offset));
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${BASE_URL}/web/search?${params.toString()}`, {
      headers: {
        'X-Subscription-Token': apiKey,
        'Accept': 'application/json',
      },
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new ApiError(res.status, text);
    }

    const data = await res.json();
    return data;
  } catch (err) {
    clearTimeout(timeout);
    if (err instanceof ApiError) throw err;
    throw new Error(`Network error: ${err.message}`);
  }
}

/**
 * Get AI summary from Brave Search (if available in response).
 */
function extractAiSummary(searchResults) {
  // Brave Search API includes AI summaries in some results
  // Check for summarizer key or featured snippets
  if (searchResults.summarizer?.key) {
    return searchResults.summarizer;
  }

  // Look for featured snippet which acts as a summary
  if (searchResults.featured_snippets?.length > 0) {
    const snippet = searchResults.featured_snippets[0];
    return {
      title: snippet.title,
      description: snippet.description,
      url: snippet.url,
    };
  }

  return null;
}

class ApiError extends Error {
  constructor(status, body) {
    let message;
    if (status === 401) {
      message = 'Invalid API key. Check your Brave Search API key at https://api.search.brave.com/';
    } else if (status === 403) {
      message = 'API quota exceeded or access denied. Check your plan at https://api.search.brave.com/';
    } else if (status === 429) {
      message = 'Rate limit exceeded. Please wait before making more requests.';
    } else {
      let detail = body;
      try {
        const parsed = JSON.parse(body);
        detail = parsed.message || parsed.error || body;
      } catch {
        // Use raw text
      }
      message = `Brave Search API error ${status}: ${detail || '(empty response)'}`;
    }
    super(message);
    this.status = status;
    this.body = body;
  }
}

module.exports = {
  braveSearch,
  extractAiSummary,
  ApiError,
  BASE_URL,
};
