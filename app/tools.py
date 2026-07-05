from google.adk.tools import ToolContext
import sqlite3
from datetime import datetime, timedelta

import os
DB_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "stocksense.db")

async def get_inventory_levels() -> dict:
    """Fetches current inventory levels for products from the live database."""
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("SELECT id, name, category, current_stock, min_reorder_qty FROM products")
        products = cursor.fetchall()
        conn.close()
        
        data = []
        for p in products:
            data.append({
                "product_id": f"SKU-{p[0]}",
                "name": p[1],
                "category": p[2],
                "stock": p[3],
                "reorder_point": p[4]
            })
        return {"status": "success", "data": data}
    except Exception as e:
        return {"status": "error", "message": str(e)}

async def get_sales_history() -> dict:
    """Fetches historical sales data for forecasting from the live database."""
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # Determine the latest date in the sales database to establish our relative "today"
        cursor.execute("SELECT MAX(date) FROM sales")
        max_date_str = cursor.fetchone()[0] # e.g. "2026-06-17"
        max_date = datetime.strptime(max_date_str, "%Y-%m-%d")
        
        # Calculate start dates for the last 30 days and the previous 30 days (for trend calculation)
        thirty_days_ago = (max_date - timedelta(days=30)).strftime("%Y-%m-%d")
        sixty_days_ago = (max_date - timedelta(days=60)).strftime("%Y-%m-%d")
        
        # Query sales in the last 30 days
        cursor.execute("""
            SELECT product_id, SUM(quantity) 
            FROM sales 
            WHERE date >= ? AND date <= ?
            GROUP BY product_id
        """, (thirty_days_ago, max_date_str))
        recent_sales = {row[0]: row[1] for row in cursor.fetchall()}
        
        # Query sales in the previous 30 days to compute trend
        cursor.execute("""
            SELECT product_id, SUM(quantity) 
            FROM sales 
            WHERE date >= ? AND date < ?
            GROUP BY product_id
        """, (sixty_days_ago, thirty_days_ago))
        prev_sales = {row[0]: row[1] for row in cursor.fetchall()}
        
        # Query all products to make sure we include everything
        cursor.execute("SELECT id, name FROM products")
        products = cursor.fetchall()
        conn.close()
        
        data = []
        for p in products:
            p_id = p[0]
            recent_qty = recent_sales.get(p_id, 0)
            prev_qty = prev_sales.get(p_id, 0)
            
            # Determine trend
            if prev_qty > 0:
                ratio = recent_qty / prev_qty
                if ratio > 1.15:
                    trend = "increasing"
                elif ratio < 0.85:
                    trend = "decreasing"
                else:
                    trend = "steady"
            else:
                trend = "increasing" if recent_qty > 0 else "steady"
                
            data.append({
                "product_id": f"SKU-{p_id}",
                "name": p[1],
                "last_30_days_sales": recent_qty,
                "trend": trend
            })
        return {"status": "success", "data": data}
    except Exception as e:
        return {"status": "error", "message": str(e)}

async def get_supplier_delays() -> dict:
    """Fetches known supplier delays from the database."""
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # Get products map to translate names to SKUs
        cursor.execute("SELECT id, name FROM products")
        prod_map = {row[1]: f"SKU-{row[0]}" for row in cursor.fetchall()}
        
        cursor.execute("SELECT supplier_name, delay_days, affected_products FROM supplier_delays")
        delays = cursor.fetchall()
        conn.close()
        
        data = []
        for d in delays:
            affected = d[2].split(", ")
            affected_skus = [prod_map.get(name, name) for name in affected]
            data.append({
                "supplier": d[0],
                "delay_days": d[1],
                "affected_products": affected_skus
            })
        return {"status": "success", "data": data}
    except Exception as e:
        return {"status": "error", "message": str(e)}
