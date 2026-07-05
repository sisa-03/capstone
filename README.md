# 📦 Inventory Forecasting Agent

An intelligent, autonomous AI agent designed to help businesses reduce stockouts and excess inventory by analyzing historical sales data, forecasting demand, and recommending optimal reorder quantities.

This project is built using the **Google Agent Development Kit (ADK)** and powered by **Gemini Models**.

[![Deploy to Render](https://render.com/images/deploy-to-render.button.svg)](https://render.com/deploy?repo=https://github.com/sisa-03/capstone)

---

## 🌟 Key Features

| Feature | Description |
|---------|-------------|
| 📈 **Demand Forecasting** | Analyzes up to 30 days of historical sales data to identify trends and predict future demand accurately. |
| 🔄 **Reorder Recommendations** | Evaluates current inventory levels against historical trends to suggest data-driven optimal reorder quantities. |
| 🚚 **Supplier Delay Monitoring** | Takes potential supplier delays into account when generating reorder alerts, allowing for earlier ordering if necessary. |
| 🛡️ **Read-Only Safety** | The agent strictly provides recommendations and is explicitly restricted from autonomously placing live orders. |
| ⚡ **Dual Triggers** | Can be triggered interactively for ad-hoc queries, or deployed as a REST API (Pub/Sub) for scheduled, ambient alerts. |

---

## 🏗️ Architecture & Workflow

The Inventory Forecasting Agent follows a structured workflow to analyze sales history, monitor logistics, and forecast demand to recommend optimal stock levels.

![Workflow Diagram](workflow_diagram.png)

### Project Architecture & Components

1. **Client Dashboard (Frontend)**:
   - A modern, responsive dashboard designed with a dark-theme glassmorphic interface.
   - Built with Vanilla HTML/JS and Chart.js for real-time visualization of inventory trends, revenue velocity, and business health.
   - Integrates an interactive Safety Stock Simulator allowing managers to adjust buffer days and visualize recommendations dynamically.

2. **FastAPI Web Server (Backend)**:
   - Built on FastAPI to serve the web application assets and expose REST API endpoints.
   - Contains modular routers for Authentication, Catalog Products, Sales Transactions, Supplier Delays, and Analytics.
   - Securely validates access tokens for authenticated users using JWT (JSON Web Tokens).

3. **Google ADK & Gemini LLM (Forecasting Agent)**:
   - Utilizes the **Google Agent Development Kit (ADK)** to orchestrate tool execution.
   - Employs **Gemini 2.5 Flash** for understanding intent, analyzing data from tool returns, and formulating structured, data-driven reorder alerts.
   - Employs a strict **Read-Only safety constraint**, ensuring the agent only recommends order quantities without placing live orders.

4. **Database Layer (SQLite)**:
   - Persists business profiles, catalog items, sales, ledger expenses, and notifications.
   - Evaluates trend slopes and demand growth rates using statistical calculations.

---

## ⚙️ Setup & Local Development

Follow these steps to run the agent locally.

### 1. Prerequisites
Ensure you have Python installed. The project relies on the following key dependencies:
- `google-adk`
- `fastapi`
- `python-dotenv`
- `uvicorn`

### 2. Configure Environment Variables
Create a `.env` file in the root of the project to securely store your Google AI Studio credentials:

```env
GOOGLE_GENAI_USE_VERTEXAI=False
GOOGLE_API_KEY="your-google-ai-studio-api-key"
MODEL="gemini-2.5-flash"
```
> [!NOTE] 
> If you are deploying this to production on Google Cloud, you can switch `GOOGLE_GENAI_USE_VERTEXAI=True` to utilize managed service accounts instead of an API key.

### 3. Run the FastAPI Server
Ensure you have your Python virtual environment activated, then start the application:

```bash
# Start the Uvicorn server locally
python app/fast_api_app.py
```

### 4. Trigger the Agent
With the server running on `http://localhost:8080`, you can send an HTTP POST request simulating a Pub/Sub event to activate the forecasting flow.

```bash
# Example cURL command to trigger the endpoint
curl -X POST http://localhost:8080/apps/app/trigger/pubsub \
  -H "Content-Type: application/json" \
  -d '{
        "message": {
          "data": "V2hhdCBzaG91bGQgSSByZW9yZGVyIHRvZGF5Pw==" 
        }
      }'
```
*(The `data` field above is base64 encoded for "What should I reorder today?")*

---

## 📊 Sample Output

When successfully triggered, the LLM will output a structured response analyzing the items, similar to this:

> **Inventory Alert: Widgets**
> - **Current Stock**: 20 units (Below reorder point of 50)
> - **Recent Sales**: Averaging 15 units/day over the last 30 days.
> - **Supplier Status**: Delayed by 3 days.
> - **Recommendation**: Order 200 units immediately to cover the delay and average lead time.
