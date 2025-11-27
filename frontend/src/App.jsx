import { useState, useEffect } from 'react'
import './App.css'

function App() {
  const [news, setNews] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchNews()
    // Refresh every 5 minutes
    const interval = setInterval(fetchNews, 5 * 60 * 1000)
    return () => clearInterval(interval)
  }, [])

  const fetchNews = async () => {
    try {
      setLoading(true)
      const response = await fetch('/api/news')
      if (!response.ok) {
        throw new Error('Failed to fetch news')
      }
      const data = await response.json()
      setNews(data)
      setError(null)
    } catch (err) {
      setError(err.message)
      console.error('Error fetching news:', err)
    } finally {
      setLoading(false)
    }
  }

  const formatDate = (pubDateString) => {
    if (!pubDateString) return ''
    const date = new Date(pubDateString)
    return date.toLocaleString('hu-HU', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  return (
    <div className="app">
      <header className="header">
        <h1>📰 Telex News Aggregator</h1>
        <p className="subtitle">Top 10 news from the past 24 hours</p>
        <button onClick={fetchNews} className="refresh-btn" disabled={loading}>
          {loading ? 'Loading...' : '🔄 Refresh'}
        </button>
      </header>

      {error && (
        <div className="error">
          <p>❌ Error: {error}</p>
        </div>
      )}

      {loading && news.length === 0 ? (
        <div className="loading">
          <div className="spinner"></div>
          <p>Loading news...</p>
        </div>
      ) : news.length === 0 ? (
        <div className="empty">
          <p>No news articles found from the past 24 hours.</p>
        </div>
      ) : (
        <div className="news-list">
          {news.map((article, index) => (
            <article key={article.id || article.link} className="news-item">
              <div className="item-number">{index + 1}</div>
              <div className="item-content">
                <div className="item-header">
                  <h2 className="item-title">{article.title}</h2>
                  <div className="item-meta">
                    {article.author && (
                      <span className="meta-item">👤 {article.author}</span>
                    )}
                    {article.category && (
                      <span className="meta-item">🏷️ {article.category}</span>
                    )}
                    <span className="meta-item">🕒 {formatDate(article.pubDateString)}</span>
                  </div>
                </div>
                {article.summary && (
                  <div className="item-summary">
                    <p>{article.summary}</p>
                  </div>
                )}
                {article.imageUrl && (
                  <div className="item-image">
                    <img src={article.imageUrl} alt={article.title} />
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

export default App

