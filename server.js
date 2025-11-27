import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import Parser from 'rss-parser';
import cron from 'node-cron';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import OpenAI from 'openai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const RSS_FEED_URL = 'https://telex.hu/rss/archivum?filters=%7B%22superTagSlugs%22%3A%5B%22belfold%22%5D%2C%22parentId%22%3A%5B%22null%22%5D%7D&perPage=100';
const DB_FILE = join(__dirname, 'news.json');

// Initialize OpenAI client (API key from environment variable)
const openai = process.env.OPENAI_API_KEY 
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

// Log OpenAI status on startup
if (openai) {
  console.log('✅ OpenAI API configured - AI summaries will be generated');
} else {
  console.log('⚠️  OpenAI API key not found - using fallback summaries');
  console.log('   Set OPENAI_API_KEY in .env file to enable AI summaries');
}

app.use(cors());
app.use(express.json());

// Initialize database file if it doesn't exist
function initDatabase() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ articles: [] }, null, 2));
  }
}

// Read articles from JSON file
function readArticles() {
  try {
    const data = fs.readFileSync(DB_FILE, 'utf8');
    const db = JSON.parse(data);
    return db.articles || [];
  } catch (error) {
    console.error('Error reading database:', error);
    return [];
  }
}

// Write articles to JSON file
function writeArticles(articles) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify({ articles }, null, 2));
  } catch (error) {
    console.error('Error writing database:', error);
  }
}

// Initialize database on startup
initDatabase();

const parser = new Parser({
  customFields: {
    item: [
      ['telex:slug', 'slug'],
      ['content:encoded', 'content']
    ]
  }
});

// Function to clean HTML and extract text
function cleanText(html) {
  if (!html) return '';
  
  // Remove HTML tags
  let text = html.replace(/<[^>]*>/g, '');
  
  // Decode HTML entities
  text = text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
  
  // Clean up whitespace
  text = text.replace(/\s+/g, ' ').trim();
  
  return text;
}

// Helper function to sleep/delay
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Function to generate AI summary (100-500 words) with retry logic
async function generateAISummary(title, description, content, retries = 3) {
  // Check if OpenAI is configured
  if (!openai) {
    console.warn('OpenAI API key not set. Using fallback summary.');
    const text = cleanText(content || description || '');
    if (text.length > 500) {
      return text.substring(0, 500).trim() + '...';
    }
    return text || 'No summary available.';
  }

  // Combine title, description, and content for context
  const fullText = cleanText(content || description || '');
  
  if (!fullText || fullText.length < 50) {
    return 'No sufficient content available for summary.';
  }

  const prompt = `Please provide a comprehensive summary of the following news article in Hungarian. The summary should be between 100-500 words, well-structured, and capture the key points and context of the article.

Title: ${title}

Article content:
${fullText}

Summary (100-500 words):`;

  // Retry logic for connection errors
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`Calling OpenAI API (attempt ${attempt}/${retries})...`);
      
      const response = await Promise.race([
        openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: 'You are a professional news summarizer. Create clear, concise summaries in Hungarian that capture the essential information from news articles. The summary must be between 100-500 words.'
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          max_tokens: 800, // Increased for 500-word summaries
          temperature: 0.7,
          timeout: 30000 // 30 second timeout
        }),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Request timeout after 30 seconds')), 30000)
        )
      ]);

      const summary = response.choices[0]?.message?.content?.trim() || '';
      
      if (!summary) {
        throw new Error('Empty response from OpenAI API');
      }
      
      // Ensure summary is within word count (rough estimate: 1 word ≈ 5 characters)
      const wordCount = summary.split(/\s+/).length;
      if (wordCount < 100) {
        console.warn(`Summary is shorter than expected (${wordCount} words)`);
        return summary;
      } else if (wordCount > 500) {
        // If too long, truncate intelligently
        const words = summary.split(/\s+/);
        return words.slice(0, 500).join(' ') + '...';
      }
      
      console.log(`✅ Summary generated successfully (${wordCount} words)`);
      return summary;
      
    } catch (error) {
      const isConnectionError = error.message.includes('Connection error') || 
                                error.message.includes('ECONNREFUSED') ||
                                error.message.includes('ETIMEDOUT') ||
                                error.message.includes('ENOTFOUND') ||
                                error.message.includes('timeout') ||
                                error.code === 'ECONNREFUSED' ||
                                error.code === 'ETIMEDOUT';
      
      console.error(`❌ Attempt ${attempt}/${retries} failed:`, error.message);
      
      if (error.response) {
        console.error('API Response Error:', {
          status: error.response.status,
          statusText: error.response.statusText,
          data: error.response.data
        });
      }
      
      if (error.status) {
        console.error('API Status Error:', {
          status: error.status,
          message: error.message
        });
      }
      
      // If it's a connection error and we have retries left, wait and retry
      if (isConnectionError && attempt < retries) {
        const waitTime = Math.min(1000 * Math.pow(2, attempt - 1), 10000); // Exponential backoff, max 10s
        console.log(`⏳ Retrying in ${waitTime/1000} seconds...`);
        await sleep(waitTime);
        continue;
      }
      
      // If it's the last attempt or not a connection error, fall back
      if (attempt === retries) {
        console.error('❌ All retry attempts failed. Using fallback summary.');
        // Fallback to simple text extraction
        const text = cleanText(content || description || '');
        if (text.length > 500) {
          return text.substring(0, 500).trim() + '...';
        }
        return text || 'No summary available.';
      }
    }
  }
  
  // Should never reach here, but just in case
  const text = cleanText(content || description || '');
  if (text.length > 500) {
    return text.substring(0, 500).trim() + '...';
  }
  return text || 'No summary available.';
}

// Function to fetch and store RSS feed
async function fetchAndStoreNews() {
  try {
    console.log('Fetching RSS feed...');
    const feed = await parser.parseURL(RSS_FEED_URL);
    
    const now = Date.now();
    const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);
    
    const existingArticles = readArticles();
    const articleMap = new Map();
    
    // Create a map of existing articles by link for quick lookup
    existingArticles.forEach(article => {
      articleMap.set(article.link, article);
    });
    
    let newCount = 0;
    let updatedCount = 0;
    
    for (const article of feed.items) {
      const pubDate = new Date(article.pubDate).getTime();
      
      // Only store articles from the past 24 hours
      if (pubDate >= twentyFourHoursAgo) {
        // Check if article already exists and has a summary
        const existingArticle = articleMap.get(article.link);
        let summary = existingArticle?.summary;
        
        // Check if summary is a fallback (short or contains "...") or if OpenAI is now available
        const isFallbackSummary = !summary || 
          summary.length < 200 || 
          (summary.endsWith('...') && summary.length < 600) ||
          summary === 'No summary available.';
        
        // Generate new summary if article is new, summary is missing, or it's a fallback and OpenAI is available
        if (!summary || (isFallbackSummary && openai)) {
          console.log(`Generating AI summary for: ${article.title}`);
          try {
            summary = await generateAISummary(
              article.title,
              article.description,
              article.content
            );
            console.log(`✅ Summary generated (${summary.split(/\s+/).length} words)`);
          } catch (error) {
            console.error(`❌ Failed to generate summary for "${article.title}":`, error.message);
            // Keep existing summary if generation fails
            summary = summary || 'No summary available.';
          }
        }
        
        const articleData = {
          id: existingArticle?.id || Date.now() + Math.random(),
          title: article.title,
          link: article.link,
          description: article.description || '',
          summary: summary,
          pubDate: pubDate,
          pubDateString: article.pubDate,
          author: article.creator || article.author || '',
          category: article.categories?.[0] || '',
          imageUrl: article.enclosure?.url || '',
          slug: article.slug || article.guid || article.link.split('/').pop() || '',
          createdAt: existingArticle?.createdAt || now
        };
        
        if (articleMap.has(article.link)) {
          // Update existing article (preserve summary if it exists)
          const existing = articleMap.get(article.link);
          Object.assign(existing, articleData);
          updatedCount++;
        } else {
          // Add new article
          articleMap.set(article.link, articleData);
          newCount++;
        }
      }
    }
    
    // Convert map back to array and sort by pubDate
    const allArticles = Array.from(articleMap.values())
      .sort((a, b) => b.pubDate - a.pubDate);
    
    writeArticles(allArticles);
    console.log(`Stored ${feed.items.length} articles from RSS feed (${newCount} new, ${updatedCount} updated)`);
  } catch (error) {
    console.error('Error fetching RSS feed:', error);
  }
}

// Get top 10 articles from past 24 hours
function getTop10News() {
  const now = Date.now();
  const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);
  
  const articles = readArticles()
    .filter(article => article.pubDate >= twentyFourHoursAgo)
    .sort((a, b) => b.pubDate - a.pubDate)
    .slice(0, 10);
  
  return articles;
}

// API endpoint to get top 10 news
app.get('/api/news', (req, res) => {
  try {
    const news = getTop10News();
    res.json(news);
  } catch (error) {
    console.error('Error fetching news:', error);
    res.status(500).json({ error: 'Failed to fetch news' });
  }
});

// API endpoint to manually trigger RSS fetch
app.post('/api/fetch', async (req, res) => {
  try {
    await fetchAndStoreNews();
    res.json({ message: 'News fetched successfully' });
  } catch (error) {
    console.error('Error fetching news:', error);
    res.status(500).json({ error: 'Failed to fetch news' });
  }
});

// API endpoint to test OpenAI connection
app.get('/api/test-openai', async (req, res) => {
  if (!openai) {
    return res.status(400).json({ 
      error: 'OpenAI API key not configured',
      configured: false
    });
  }
  
  try {
    console.log('Testing OpenAI API connection...');
    const response = await Promise.race([
      openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'user',
            content: 'Say "Hello" in one word.'
          }
        ],
        max_tokens: 10,
        timeout: 15000
      }),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Request timeout after 15 seconds')), 15000)
      )
    ]);
    
    const result = response.choices[0]?.message?.content?.trim() || '';
    res.json({ 
      success: true,
      message: 'OpenAI API connection successful',
      response: result,
      configured: true
    });
  } catch (error) {
    console.error('OpenAI test failed:', error);
    res.status(500).json({ 
      error: 'OpenAI API connection failed',
      message: error.message,
      code: error.code,
      type: error.type,
      configured: true,
      details: error.response?.data || error.status
    });
  }
});

// API endpoint to regenerate summaries for all articles
app.post('/api/regenerate-summaries', async (req, res) => {
  if (!openai) {
    return res.status(400).json({ error: 'OpenAI API key not configured' });
  }
  
  try {
    console.log('Regenerating summaries for all articles...');
    const articles = readArticles();
    const now = Date.now();
    const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);
    
    const recentArticles = articles.filter(article => article.pubDate >= twentyFourHoursAgo);
    let regenerated = 0;
    
    for (const article of recentArticles) {
      try {
        console.log(`Regenerating summary for: ${article.title}`);
        const newSummary = await generateAISummary(
          article.title,
          article.description,
          ''
        );
        article.summary = newSummary;
        regenerated++;
      } catch (error) {
        console.error(`Failed to regenerate summary for "${article.title}":`, error.message);
      }
    }
    
    writeArticles(articles);
    res.json({ 
      message: `Summaries regenerated successfully`,
      regenerated,
      total: recentArticles.length
    });
  } catch (error) {
    console.error('Error regenerating summaries:', error);
    res.status(500).json({ error: 'Failed to regenerate summaries' });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Root endpoint (only in development, production serves React app)
if (process.env.NODE_ENV !== 'production') {
  app.get('/', (req, res) => {
    res.json({ 
      message: 'News Aggregator API',
      endpoints: {
        news: '/api/news - Get top 10 news from past 24 hours',
        fetch: '/api/fetch - Manually trigger RSS fetch (POST)',
        health: '/api/health - Health check'
      }
    });
  });
}

// Serve static files from React app in production (must be after all API routes)
if (process.env.NODE_ENV === 'production') {
  const frontendPath = join(__dirname, 'frontend', 'dist');
  
  // Serve static files (CSS, JS, images, etc.)
  app.use(express.static(frontendPath));
  
  // Handle React routing - return all non-API requests to React app
  app.get('*', (req, res) => {
    // Don't serve index.html for API routes
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API endpoint not found' });
    }
    res.sendFile(join(frontendPath, 'index.html'));
  });
}

// Schedule RSS fetch every hour
cron.schedule('0 * * * *', () => {
  fetchAndStoreNews();
});

// Initial fetch on server start
fetchAndStoreNews().then(() => {
  console.log('Initial news fetch completed');
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
