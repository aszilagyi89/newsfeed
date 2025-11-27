# News Aggregator Webapp

A modern news aggregator that collects and displays the top 10 news articles from Telex.hu RSS feed from the past 24 hours.

## Features

- 📰 Fetches news from Telex.hu RSS feed
- ⏰ Filters articles from the past 24 hours
- 🤖 AI-generated summaries (100-500 words) using OpenAI
- 📋 List layout - one article per row
- 🗄️ Stores articles in JSON file (no native dependencies)
- 🔄 Auto-refreshes every hour
- 🎨 Modern React frontend with beautiful UI
- 📱 Responsive design

## Tech Stack

### Backend
- Node.js with Express
- JSON file storage (no native dependencies)
- RSS Parser for fetching feed
- OpenAI API for AI-generated summaries
- node-cron for scheduled updates

### Frontend
- React 18
- Vite for fast development
- Modern CSS with responsive design

## Installation

1. Install backend dependencies:
```bash
npm install
```

2. Install frontend dependencies:
```bash
cd frontend
npm install
cd ..
```

3. Set up OpenAI API key (optional but recommended for AI summaries):
   - Get your API key from [OpenAI Platform](https://platform.openai.com/api-keys)
   - Create a `.env` file in the root directory:
   ```bash
   OPENAI_API_KEY=your_api_key_here
   ```
   - If no API key is provided, the app will use a simple text extraction fallback

## Running the Application

### Development Mode

1. Start the backend server (in root directory):
```bash
npm start
# or for auto-reload:
npm run dev
```

The backend will run on `http://localhost:3001`

2. In a new terminal, start the frontend:
```bash
cd frontend
npm run dev
```

The frontend will run on `http://localhost:3000` and will proxy API requests to the backend.

### Production Build

1. Build the frontend:
```bash
cd frontend
npm run build
```

2. The backend can be run with:
```bash
npm start
```

## API Endpoints

- `GET /api/news` - Get top 10 news articles from past 24 hours
- `POST /api/fetch` - Manually trigger RSS feed fetch
- `GET /api/health` - Health check endpoint
- `GET /api/test-openai` - Test OpenAI connection
- `POST /api/regenerate-summaries` - Regenerate summaries for all articles

## Database

The application uses a JSON file (`news.json`) to store articles. The database file is automatically created on first run. This approach requires no native dependencies or build tools.

## Scheduling

The RSS feed is automatically fetched:
- On server startup
- Every hour (using cron job)

## AI Summaries

The application uses OpenAI's GPT-4o-mini model to generate comprehensive summaries (100-500 words) for each news article. Summaries are:
- Generated in Hungarian
- Between 100-500 words
- Cached to avoid regenerating for existing articles
- Fallback to simple text extraction if OpenAI API key is not configured

## License

ISC

