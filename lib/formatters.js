/**
 * Format Brave Search results as markdown.
 */
function formatSearchResults(data, query, options = {}) {
  const results = data.web?.results || [];
  const aiSummary = extractAiSummary(data);

  let output = '';

  // Add AI summary if present and requested
  if (aiSummary && options.includeSummary !== false) {
    output += '## AI Summary\n\n';
    if (aiSummary.title) {
      output += `**${aiSummary.title}**\n\n`;
    }
    if (aiSummary.description) {
      output += `${aiSummary.description}\n\n`;
    }
    if (aiSummary.url) {
      output += `[Source](${aiSummary.url})\n\n`;
    }
    output += '---\n\n';
  }

  // Format web results
  if (results.length === 0) {
    output += '_No results found._';
    return output;
  }

  output += `## Search Results (${results.length})\n\n`;

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    output += `${i + 1}. **${result.title || 'Untitled'}**\n`;
    output += `   ${result.url || ''}\n`;

    if (result.description) {
      const desc = result.description.length > 300
        ? result.description.substring(0, 300) + '...'
        : result.description;
      output += `   ${desc}\n`;
    }

    // Add extra snippets if available
    if (result.extra_snippets?.length > 0) {
      output += '\n   _Additional info:_\n';
      for (const snippet of result.extra_snippets.slice(0, 2)) {
        output += `   - ${snippet}\n`;
      }
    }

    output += '\n';
  }

  // Add pagination info if available
  if (data.query?.next) {
    output += `\n_More results available. Use offset to see next page._\n`;
  }

  return output;
}

/**
 * Extract AI summary from Brave Search response.
 */
function extractAiSummary(data) {
  // Check for featured snippets which serve as AI summaries
  if (data.featured_snippets?.length > 0) {
    const snippet = data.featured_snippets[0];
    return {
      title: snippet.title,
      description: snippet.description,
      url: snippet.url,
    };
  }

  // Check for summarizer in the response
  if (data.summarizer?.key) {
    return {
      title: 'AI Summary',
      description: data.summarizer.description || data.summarizer.text,
      url: data.summarizer.url,
    };
  }

  // Check for discussions which might have useful info
  if (data.discussions?.results?.length > 0) {
    const discussion = data.discussions.results[0];
    return {
      title: `Discussion: ${discussion.title}`,
      description: discussion.description,
      url: discussion.url,
    };
  }

  return null;
}

/**
 * Format a markdown table from array of objects.
 */
function markdownTable(rows, columns, headers = {}) {
  if (!rows || rows.length === 0) return '_No results._';

  const displayHeaders = columns.map(col => headers[col] || col);
  const separator = columns.map(() => '---');

  const lines = [
    `| ${displayHeaders.join(' | ')} |`,
    `| ${separator.join(' | ')} |`,
    ...rows.map(row =>
      `| ${columns.map(col => {
        const val = row[col];
        if (val === null || val === undefined) return '';
        return String(val).replace(/\|/g, '\\|').replace(/\n/g, ' ');
      }).join(' | ')} |`
    ),
  ];

  return lines.join('\n');
}

/**
 * Format browser action result.
 */
function formatBrowserAction(action, result) {
  switch (action) {
    case 'launch':
      return `Brave browser launched${result.headless ? ' (headless)' : ''}`;
    case 'navigate':
      return `Navigated to ${result.url}`;
    case 'screenshot':
      return `Screenshot captured: ${result.title || 'page'} (${result.sizeKB}KB)`;
    case 'content':
      return `Page content extracted (${result.length} characters)`;
    case 'close':
      return 'Browser closed';
    default:
      return `Action ${action} completed`;
  }
}

/**
 * Truncate text with ellipsis.
 */
function truncate(text, maxLen = 100) {
  if (!text || text.length <= maxLen) return text;
  return text.substring(0, maxLen - 3) + '...';
}

module.exports = {
  formatSearchResults,
  extractAiSummary,
  markdownTable,
  formatBrowserAction,
  truncate,
};
