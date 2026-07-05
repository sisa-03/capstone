import React, { useState } from 'react';
import axios from 'axios';
import { Package, TrendingUp, AlertTriangle, Activity, Sparkles, RefreshCw, BarChart2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import './index.css';

function App() {
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);
  const [error, setError] = useState(null);

  const triggerForecast = async () => {
    setLoading(true);
    setError(null);
    try {
      // We hit our custom /api/forecast endpoint that synchronously awaits the ADK Runner
      const res = await axios.post('http://localhost:8080/api/forecast', {
        query: "What should I reorder today? Take into account current stock, 30 day sales, and supplier delays."
      });
      
      setResponse(res.data.forecast);
    } catch (err) {
      console.error(err);
      if (err.response && err.response.status === 503) {
        setError("The AI model is currently experiencing high demand. Please try again in a few moments.");
      } else {
        setError("Failed to generate forecast. Ensure the FastAPI backend is running on port 8080.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container">
      <header className="header animate-fade-in">
        <h1>
          <Activity size={32} color="#3B82F6" />
          Inventory Command Center
        </h1>
        <button 
          className="btn-primary" 
          onClick={triggerForecast} 
          disabled={loading}
        >
          {loading ? (
            <><RefreshCw className="spinner" size={20} /> Analyzing Data...</>
          ) : (
            <><Sparkles size={20} /> Run AI Forecast</>
          )}
        </button>
      </header>

      <main>
        <div className="dashboard-grid animate-fade-in" style={{ animationDelay: '0.1s' }}>
          <div className="glass-panel stat-card">
            <div className="stat-header">
              <span>Total Active SKUs</span>
              <Package size={20} color="#3B82F6" />
            </div>
            <div className="stat-value">3</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: 'auto' }}>
              Across 1 warehouse location
            </div>
          </div>

          <div className="glass-panel stat-card">
            <div className="stat-header">
              <span>Monthly Sales Velocity</span>
              <TrendingUp size={20} color="#10B981" />
            </div>
            <div className="stat-value">~15/day</div>
            <div style={{ color: 'var(--success)', fontSize: '0.85rem', marginTop: 'auto', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <TrendingUp size={14} /> +12% from last month
            </div>
          </div>

          <div className="glass-panel stat-card" style={{ borderColor: 'rgba(245, 158, 11, 0.3)' }}>
            <div className="stat-header">
              <span>Supplier Alerts</span>
              <AlertTriangle size={20} color="#F59E0B" />
            </div>
            <div className="stat-value" style={{ color: 'var(--warning)' }}>1 Delay</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: 'auto' }}>
              Widgets supplier delayed by 3 days
            </div>
          </div>
        </div>

        {/* Real-time Charts Placeholder */}
        <div className="glass-panel animate-fade-in" style={{ animationDelay: '0.2s', marginBottom: '2rem', display: 'flex', flexDirection: 'column', minHeight: '300px' }}>
          <div className="stat-header" style={{ marginBottom: '1.5rem', fontSize: '1.1rem' }}>
            <span><BarChart2 size={20} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '8px' }}/> Inventory Level Trends (30 Days)</span>
          </div>
          <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: '2%', paddingBottom: '10px', borderBottom: '1px solid var(--panel-border)', position: 'relative' }}>
            {/* Simple CSS Bar Chart Mockup */}
            {[40, 60, 35, 80, 50, 45, 75, 90, 65, 30].map((height, i) => (
              <div key={i} style={{ 
                flex: 1, 
                height: `${height}%`, 
                background: `linear-gradient(to top, rgba(59, 130, 246, 0.8), rgba(139, 92, 246, 0.8))`,
                borderRadius: '4px 4px 0 0',
                transition: 'height 1s ease',
                animation: `fadeIn 0.5s ease ${i * 0.05}s forwards`
              }}></div>
            ))}
          </div>
        </div>

        {error && (
          <div className="glass-panel animate-fade-in" style={{ borderColor: 'var(--danger)', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#fff', marginBottom: '2rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 'bold' }}>
              <AlertTriangle size={20} /> Error
            </div>
            <p style={{ marginTop: '0.5rem' }}>{error}</p>
          </div>
        )}

        {response && (
          <div className="glass-panel ai-panel animate-fade-in">
            <div className="ai-panel-header">
              <Sparkles color="#8B5CF6" />
              AI Agent Recommendation
            </div>
            <div className="markdown-body">
              <ReactMarkdown>{response}</ReactMarkdown>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
