// static/app.js

const API_BASE = "/api";
let currentToken = localStorage.getItem("stocksense_token") || "";
let currentUser = null;
let charts = {}; // holds Chart.js instances
let cachedForecast = null; // cached predictive forecast dataset

// Frontend API In-memory Caches for Performance Optimization
let cacheProducts = null;
let cacheSales = null;
let cacheExpenses = null;
let cacheSummary = null;

// Run on page load
document.addEventListener("DOMContentLoaded", () => {
    initApp();
    setupEventHandlers();
});

// Clear caches on updates
function clearAllCaches() {
    cacheProducts = null;
    cacheSales = null;
    cacheExpenses = null;
    cacheSummary = null;
}

// Initialize application state
function initApp() {
    lucide.createIcons();
    
    // Check if token exists
    if (currentToken) {
        verifyTokenAndLoad();
    } else {
        switchView("auth");
    }
}

// Check backend JWT validation
async function verifyTokenAndLoad() {
    try {
        const res = await fetch(`${API_BASE}/auth/profile`, { headers: getHeaders() });
        if (res.ok) {
            currentUser = await res.json();
            
            // Set User & Business Profile info
            document.getElementById("profile-user-name").innerText = currentUser.full_name;
            document.getElementById("avatar-letters").innerText = getInitials(currentUser.full_name);
            document.getElementById("header-biz-name").innerText = currentUser.business.name;
            
            lucide.createIcons();
            switchView("home");
            reloadAllDashboards();
        } else {
            handleLogout();
        }
    } catch (e) {
        console.error("Token verification failed", e);
        handleLogout();
    }
}

// Token helper headers
function getHeaders() {
    return {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${currentToken}`
    };
}

// Switch view panels in Desktop UI
function switchView(viewId) {
    if (!currentToken && viewId !== "auth") {
        viewId = "auth";
    }
    
    if (viewId === "auth") {
        document.getElementById("view-auth").style.display = "flex";
        document.getElementById("view-main").style.display = "none";
    } else {
        document.getElementById("view-auth").style.display = "none";
        document.getElementById("view-main").style.display = "block";
    }

    // Toggle active state in sidebar navigation
    document.querySelectorAll(".sidebar-nav-item").forEach(item => {
        item.classList.remove("active");
    });
    const activeNavItem = document.getElementById(`nav-btn-${viewId}`);
    if (activeNavItem) {
        activeNavItem.classList.add("active");
    }

    // Hide all view panels
    document.querySelectorAll(".view-panel").forEach(p => p.classList.remove("active"));
    const target = document.getElementById(`view-${viewId}`);
    if (target) {
        target.classList.add("active");
        
        // Trigger specific view loads
        if (currentToken) {
            if (viewId === "home") {
                fetchDashboardSummary();
                loadProducts();
            }
            if (viewId === "analytics") loadAnalytics();
            if (viewId === "settings") loadSettingsView();
            if (viewId === "alerts") loadAlerts();
        }
    }
}

// Helper to get initials
function getInitials(name) {
    if (!name) return "AM";
    return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
}

// Toggle between Login & Register tabs in Auth view
function toggleAuthTab(mode) {
    document.querySelectorAll(".auth-tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".auth-form").forEach(f => f.classList.remove("active"));
    
    if (mode === "login") {
        document.getElementById("auth-tab-login").classList.add("active");
        document.getElementById("login-form").classList.add("active");
    } else {
        document.getElementById("auth-tab-register").classList.add("active");
        document.getElementById("register-form").classList.add("active");
    }
}

// Setup all click event handlers and form submissions
function setupEventHandlers() {
    // 1. Auth Submissions
    document.getElementById("login-form").addEventListener("submit", handleLogin);
    document.getElementById("register-form").addEventListener("submit", handleRegister);
    
    // 2. DB Reseed Demo data
    document.getElementById("reseed-db-btn").addEventListener("click", triggerReseed);
    
    // 3. Reports downloads
    document.getElementById("export-excel-btn").addEventListener("click", () => downloadReport("excel"));
    document.getElementById("export-pdf-btn").addEventListener("click", () => downloadReport("pdf"));
    
    // 4. CRUD forms
    document.getElementById("product-crud-form").addEventListener("submit", handleProductSave);
    document.getElementById("product-search").addEventListener("input", filterProducts);
    
    // 5. Recording Sales Form Stepper
    document.getElementById("sale-qty-minus").addEventListener("click", () => adjustSaleQty(-1));
    document.getElementById("sale-qty-plus").addEventListener("click", () => adjustSaleQty(1));
    document.getElementById("sale-product-select").addEventListener("change", handleSaleProductChange);
    document.getElementById("sale-quantity").addEventListener("input", updateSaleInvoiceTotal);
    document.getElementById("sale-price-override").addEventListener("input", updateSaleInvoiceTotal);
    document.getElementById("record-sale-form").addEventListener("submit", handleRecordSale);

    // 6. Analytics Report Select
    document.getElementById("report-select").addEventListener("change", handleReportSelectChange);
    document.getElementById("forecast-product-select").addEventListener("change", renderForecastGraphsAndTables);

    // 7. AI Forecasting optimization click
    document.getElementById("run-agent-forecast-btn").addEventListener("click", runForecastOptimization);

    // 8. Settings custom delay form
    document.getElementById("add-delay-form").addEventListener("submit", handleAddDelaySubmit);

    // 9. Interactive Safety Stock Simulator Slider
    document.getElementById("simulator-days-range").addEventListener("input", (e) => {
        const days = parseInt(e.target.value);
        document.getElementById("simulator-days-text").innerText = days;
        renderProductsTable(cacheProducts || []);
    });
}

// Optimized Cached Data Access API wrappers
async function getCachedProducts(force = false) {
    if (force || !cacheProducts) {
        const res = await fetch(`${API_BASE}/products`, { headers: getHeaders() });
        if (res.ok) cacheProducts = await res.json();
    }
    return cacheProducts || [];
}

async function getCachedSales(force = false) {
    if (force || !cacheSales) {
        const res = await fetch(`${API_BASE}/sales`, { headers: getHeaders() });
        if (res.ok) cacheSales = await res.json();
    }
    return cacheSales || [];
}

async function getCachedExpenses(force = false) {
    if (force || !cacheExpenses) {
        const res = await fetch(`${API_BASE}/expenses`, { headers: getHeaders() });
        if (res.ok) cacheExpenses = await res.json();
    }
    return cacheExpenses || [];
}

async function getCachedSummary(force = false) {
    if (force || !cacheSummary) {
        const res = await fetch(`${API_BASE}/analytics/summary`, { headers: getHeaders() });
        if (res.ok) cacheSummary = await res.json();
    }
    return cacheSummary;
}

// Handle Authentication Login
async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById("login-email").value;
    const password = document.getElementById("login-password").value;
    
    try {
        const formData = new URLSearchParams();
        formData.append("username", email);
        formData.append("password", password);
        
        const response = await fetch(`${API_BASE}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: formData
        });
        
        if (response.ok) {
            const data = await response.json();
            currentToken = data.access_token;
            localStorage.setItem("stocksense_token", currentToken);
            clearAllCaches();
            verifyTokenAndLoad();
        } else {
            const err = await response.json();
            alert(`Error: ${err.detail || "Authentication Failed"}`);
        }
    } catch (err) {
        alert("Failed to reach server backend API.");
    }
}

// Handle Registration
async function handleRegister(e) {
    e.preventDefault();
    const email = document.getElementById("reg-email").value;
    const password = document.getElementById("reg-password").value;
    const name = document.getElementById("reg-name").value;
    const bizName = document.getElementById("reg-biz-name").value;
    const category = document.getElementById("reg-category").value;
    
    try {
        const res = await fetch(`${API_BASE}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password, full_name: name })
        });
        
        if (res.ok) {
            // Log in right away
            const loginRes = await fetch(`${API_BASE}/auth/login`, {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({ username: email, password: password })
            });
            
            if (loginRes.ok) {
                const data = await loginRes.json();
                currentToken = data.access_token;
                localStorage.setItem("stocksense_token", currentToken);
                clearAllCaches();
                
                // Configure Business profile using PUT endpoint
                await fetch(`${API_BASE}/auth/business`, {
                    method: "PUT",
                    headers: getHeaders(),
                    body: JSON.stringify({
                        name: bizName,
                        category: category,
                        address: "Silicon Valley Warehouse",
                        phone: "+1-555-0199"
                    })
                });
                
                verifyTokenAndLoad();
            }
        } else {
            const err = await res.json();
            alert(`Error: ${err.detail}`);
        }
    } catch (err) {
        alert("Failed to hit registration API.");
    }
}

// Handle Logout
function handleLogout() {
    currentToken = "";
    currentUser = null;
    clearAllCaches();
    localStorage.removeItem("stocksense_token");
    switchView("auth");
}

// Seed or Reset Database
async function triggerReseed() {
    if (!confirm("Are you sure you want to restore the default StockSense dataset? This will overwrite recent modifications.")) return;
    
    try {
        const res = await fetch(`${API_BASE}/reports/seed`, { method: "POST" });
        if (res.ok) {
            alert("Database reseeded successfully!");
            clearAllCaches();
            if (currentToken) {
                verifyTokenAndLoad();
            } else {
                document.getElementById("login-email").value = "manager@stocksense.com";
                document.getElementById("login-password").value = "password123";
                document.getElementById("login-form").dispatchEvent(new Event('submit'));
            }
        } else {
            alert("Seeding failed.");
        }
    } catch (err) {
        alert("Failed to hit seeder API endpoint.");
    }
}

// Download Excel or PDF Business Audit
function downloadReport(format) {
    if (!currentToken) {
        alert("Please log in to export documents.");
        return;
    }
    const endpoint = format === "excel" ? "excel" : "pdf";
    window.open(`${API_BASE}/reports/${endpoint}?token=${currentToken}`, "_blank");
}

// ========================================================
// CORE WEB VIEW LOADERS
// ========================================================

// Reloads active report & updates badge count
function reloadAllDashboards() {
    const analyticsView = document.getElementById("view-analytics");
    if (analyticsView && analyticsView.classList.contains("active")) {
        const reportVal = document.getElementById("report-select").value;
        loadAnalyticsReport(reportVal);
    }
    const settingsView = document.getElementById("view-settings");
    if (settingsView && settingsView.classList.contains("active")) {
        loadSettingsView();
    }
    fetchNotificationsCount();
    updateForecastKPIs();
}

// Calculate standard weekly velocity based on historical Sales array
function getProductWeeklySalesRate(productId) {
    const salesList = cacheSales || [];
    // Filter sales for this product in past 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const pSales = salesList.filter(s => s.product_id === productId && new Date(s.date) >= thirtyDaysAgo);
    const totalQty = pSales.reduce((sum, s) => sum + s.quantity, 0);
    return (totalQty / 30) * 7; // weekly rate
}

// Fetch dashboard KPIs (Utilizing Frontend API Cache layer)
async function fetchDashboardSummary() {
    try {
        const data = await getCachedSummary();
        const prods = await getCachedProducts();
        const sales = await getCachedSales();
        const expenses = await getCachedExpenses();

        if (data && prods && sales && expenses) {
            // Total revenue, sales count, profit, stock value
            document.getElementById("stat-revenue").innerText = `₹${data.total_revenue.toLocaleString()}`;
            document.getElementById("stat-sales").innerText = data.total_sales;
            document.getElementById("stat-profit").innerText = `₹${data.total_profit.toLocaleString()}`;
            document.getElementById("stat-inventory").innerText = `₹${data.inventory_value.toLocaleString()}`;
            
            // Average Order Value (AOV)
            const aov = data.total_sales > 0 ? (data.total_revenue / data.total_sales) : 0;
            document.getElementById("stat-aov").innerText = `₹${aov.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;

            // Total operational expenses
            const totalExp = expenses.reduce((sum, e) => sum + e.amount, 0);
            document.getElementById("stat-expenses").innerText = `₹${totalExp.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;

            // Health Score Circular Gauge
            const healthScore = Math.round(data.business_health_score);
            document.getElementById("health-score-text").textContent = `${healthScore}%`;
            
            // Circular stroke mapping
            const progressCircle = document.getElementById("health-progress");
            const strokeDash = `${healthScore}, 100`;
            progressCircle.setAttribute("stroke-dasharray", strokeDash);
            
            // Toggle health progress color based on score
            if (healthScore >= 70) {
                progressCircle.setAttribute("stroke", "#10B981"); // Success green
            } else if (healthScore >= 45) {
                progressCircle.setAttribute("stroke", "#F59E0B"); // Warning orange
            } else {
                progressCircle.setAttribute("stroke", "#EF4444"); // Alert red
            }

            // 2. Render Leaderboard HTML (Sales revenue mapped to correct catalog product ID)
            const revMap = {};
            sales.forEach(s => {
                revMap[s.product_id] = (revMap[s.product_id] || 0) + s.total_sales;
            });
            
            const leaderboardData = prods.map(p => ({
                name: p.name,
                revenue: revMap[p.id] || 0,
                stock: p.current_stock
            })).sort((a,b) => b.revenue - a.revenue).slice(0, 5);
            
            const leaderboardEl = document.getElementById("top-products-leaderboard");
            const maxRev = leaderboardData[0]?.revenue || 1;
            leaderboardEl.innerHTML = leaderboardData.map(item => `
                <div style="display:flex; flex-direction:column; gap:4px;">
                    <div style="display:flex; justify-content:space-between; font-size:0.85rem;">
                        <b>${item.name}</b>
                        <span style="color:#6366f1; font-weight:600;">₹${item.revenue.toLocaleString()}</span>
                    </div>
                    <div style="width:100%; height:6px; background:rgba(255,255,255,0.05); border-radius:3px; overflow:hidden;">
                        <div style="width:${(item.revenue / maxRev) * 100}%; height:100%; background:linear-gradient(to right, #6366f1, #a855f7); border-radius:3px;"></div>
                    </div>
                </div>
            `).join('');

            // 3. Render Recent Transaction Log
            const recentSales = sales.slice(-5).reverse();
            const recentListEl = document.getElementById("recent-transactions-list");
            recentListEl.innerHTML = recentSales.map(s => `
                <div class="glass-card" style="padding:10px; margin-bottom:0; display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.01); border-radius: 8px;">
                    <div>
                        <b style="font-size:0.85rem; color:#fff;">${s.product_name || 'Product'}</b>
                        <span style="display:block; font-size:0.75rem; color:var(--text-muted);">${s.date}</span>
                    </div>
                    <div style="text-align:right;">
                        <span style="font-weight:600; font-size:0.85rem;">₹${s.total_sales.toFixed(2)}</span>
                        <span style="display:block; font-size:0.75rem; color:#10b981;">Qty: ${s.quantity}</span>
                    </div>
                </div>
            `).join('');
        }
    } catch (e) {
        console.error("Failed to load dashboard KPIs", e);
    }
}

// Fetch active alerts count for badge icon
async function fetchNotificationsCount() {
    try {
        const res = await fetch(`${API_BASE}/notifications?unread_only=true`, { headers: getHeaders() });
        if (res.ok) {
            const data = await res.json();
            const badge = document.getElementById("header-notif-count");
            if (data.length > 0) {
                badge.innerText = data.length;
                badge.style.display = "inline-flex";
            } else {
                badge.style.display = "none";
            }
        }
    } catch (e) {
        console.warn("Notifications check failed", e);
    }
}

// Load Alerts list view
async function loadAlerts() {
    const listContainer = document.getElementById("notifications-list");
    listContainer.innerHTML = `<div class="loader-placeholder">Loading alerts...</div>`;
    
    try {
        const res = await fetch(`${API_BASE}/notifications`, { headers: getHeaders() });
        if (res.ok) {
            const data = await res.json();
            if (data.length === 0) {
                listContainer.innerHTML = `
                    <div style="text-align: center; color: #64748b; padding: 40px 0;">
                        <i data-lucide="bell-off" style="width: 48px; height: 48px; margin-bottom: 12px; color: #475569;"></i>
                        <p>No system alerts at this moment.</p>
                    </div>
                `;
                lucide.createIcons();
                return;
            }
            
            listContainer.innerHTML = data.map(n => {
                let alertColor = "border-left: 4px solid #3b82f6;"; // Info
                if (n.type === "low_stock") alertColor = "border-left: 4px solid #ef4444;";
                if (n.type === "demand_surge") alertColor = "border-left: 4px solid #f59e0b;";
                
                return `
                    <div class="glass-card" style="padding: 16px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; ${alertColor}">
                        <div>
                            <p style="color: #f1f5f9; font-weight: 500; margin-bottom: 4px;">${n.message}</p>
                            <span style="font-size: 0.75rem; color: #64748b;">${n.date} • ${n.type.replace('_', ' ').toUpperCase()}</span>
                        </div>
                        ${!n.is_read ? `
                            <button class="outline-btn" style="padding: 4px 8px; font-size: 0.75rem;" onclick="markAlertRead(${n.id})">Mark Read</button>
                        ` : '<span style="color:#64748b; font-size:0.75rem;">Archived</span>'}
                    </div>
                `;
            }).join('');
        }
    } catch (e) {
        listContainer.innerHTML = `<p style="color: #ef4444;">Failed to retrieve system notifications.</p>`;
    }
}

// Mark alert as read (Fixed POST method update)
async function markAlertRead(id) {
    try {
        const res = await fetch(`${API_BASE}/notifications/${id}/read`, {
            method: "POST",
            headers: getHeaders()
        });
        if (res.ok) {
            loadAlerts();
            fetchNotificationsCount();
        }
    } catch (e) {
        console.error(e);
    }
}

// ========================================================
// PRODUCTS CATALOG MANAGEMENT
// ========================================================

// Fetch products from backend (Optimized Cache Layer)
async function loadProducts() {
    const tbody = document.getElementById("products-table-tbody");
    tbody.innerHTML = `<tr><td colspan="9" style="text-align: center;">Loading products...</td></tr>`;
    
    try {
        const products = await getCachedProducts();
        renderProductsTable(products);
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: #ef4444;">Failed to load catalog inventory.</td></tr>`;
    }
}

// Render inventory items table rows
function renderProductsTable(products) {
    const tbody = document.getElementById("products-table-tbody");
    if (products.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: #64748b;">No products in catalog.</td></tr>`;
        return;
    }

    // Safety Stock Simulator slider val
    const sliderDaysVal = parseInt(document.getElementById("simulator-days-range").value) || 10;
    
    tbody.innerHTML = products.map(p => {
        const isLow = p.current_stock <= p.min_reorder_qty;

        // Simulated AI Suggestion calculation based on weekly sales rate
        const weeklyRate = getProductWeeklySalesRate(p.id);
        const dailyRate = weeklyRate / 7;
        const targetSafetyStock = dailyRate * sliderDaysVal;
        const suggestionQty = targetSafetyStock - p.current_stock;
        
        let aiSuggestion = `<span style="color:#64748b; font-size:11px;">Adequate Stock</span>`;
        if (suggestionQty > 0) {
            aiSuggestion = `<span style="color:#a855f7; font-weight:700; font-size:11px; display:flex; align-items:center; gap:4px;"><i data-lucide="sparkles" style="width:10px; height:10px;"></i> Reorder ${Math.ceil(suggestionQty)} u</span>`;
        }

        return `
            <tr style="${isLow ? 'background-color: rgba(239, 68, 68, 0.03);' : ''}">
                <td><b>${p.name}</b></td>
                <td><span class="badge">${p.category}</span></td>
                <td>₹${p.purchase_price.toFixed(2)}</td>
                <td>₹${p.selling_price.toFixed(2)}</td>
                <td>
                    <span style="font-weight: 700; color: ${isLow ? '#ef4444' : '#10b981'}">
                        ${p.current_stock} units
                    </span>
                    ${isLow ? '<span style="display:block; font-size:9px; color:#ef4444;">⚠️ LOW</span>' : ''}
                </td>
                <td>${p.min_reorder_qty} units</td>
                <td>${aiSuggestion}</td>
                <td>
                    <span style="display:block; font-size:11px;">${p.supplier_name || '--'}</span>
                    <span style="font-size:10px; color:#64748b;">${p.supplier_contact || ''}</span>
                </td>
                <td>
                    <button class="outline-btn" style="padding: 4px 8px; font-size: 0.75rem; margin-right: 4px;" onclick="openProductModal(${p.id})">Edit</button>
                    <button class="outline-btn" style="padding: 4px 8px; font-size: 0.75rem; color: #ef4444; border-color: rgba(239,68,68,0.2);" onclick="deleteProduct(${p.id})">Delete</button>
                </td>
            </tr>
        `;
    }).join('');
    lucide.createIcons();
}

// Filter product list
function filterProducts() {
    const query = document.getElementById("product-search").value.toLowerCase();
    const filtered = (cacheProducts || []).filter(p => 
        p.name.toLowerCase().includes(query) || 
        p.category.toLowerCase().includes(query) ||
        (p.supplier_name && p.supplier_name.toLowerCase().includes(query))
    );
    renderProductsTable(filtered);
}

// Open Product Modal Form
function openProductModal(id = null) {
    const modal = document.getElementById("product-modal");
    const title = document.getElementById("modal-title");
    const form = document.getElementById("product-crud-form");
    
    form.reset();
    document.getElementById("crud-prod-id").value = "";
    
    if (id) {
        title.innerText = "Edit Catalog Product";
        const prod = (cacheProducts || []).find(p => p.id === id);
        if (prod) {
            document.getElementById("crud-prod-id").value = prod.id;
            document.getElementById("crud-name").value = prod.name;
            document.getElementById("crud-category").value = prod.category;
            document.getElementById("crud-purchase-price").value = prod.purchase_price;
            document.getElementById("crud-selling-price").value = prod.selling_price;
            document.getElementById("crud-stock").value = prod.current_stock;
            document.getElementById("crud-reorder-qty").value = prod.min_reorder_qty;
            document.getElementById("crud-supplier").value = prod.supplier_name || "";
            document.getElementById("crud-contact").value = prod.supplier_contact || "";
        }
    } else {
        title.innerText = "Add New Catalog Product";
    }
    
    modal.classList.add("active");
}

// Close Product Modal
function closeProductModal() {
    document.getElementById("product-modal").classList.remove("active");
}

// Save Product Details
async function handleProductSave(e) {
    e.preventDefault();
    const pId = document.getElementById("crud-prod-id").value;
    
    const payload = {
        name: document.getElementById("crud-name").value,
        category: document.getElementById("crud-category").value,
        purchase_price: parseFloat(document.getElementById("crud-purchase-price").value),
        selling_price: parseFloat(document.getElementById("crud-selling-price").value),
        current_stock: parseInt(document.getElementById("crud-stock").value),
        min_reorder_qty: parseInt(document.getElementById("crud-reorder-qty").value),
        supplier_name: document.getElementById("crud-supplier").value || null,
        supplier_contact: document.getElementById("crud-contact").value || null
    };
    
    const url = pId ? `${API_BASE}/products/${pId}` : `${API_BASE}/products`;
    const method = pId ? "PUT" : "POST";
    
    try {
        const res = await fetch(url, {
            method: method,
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });
        
        if (res.ok) {
            alert("Product catalog item saved successfully.");
            closeProductModal();
            clearAllCaches();
            getCachedProducts(true).then(renderProductsTable);
            reloadAllDashboards();
        } else {
            const err = await res.json();
            alert(`Error: ${err.detail}`);
        }
    } catch (e) {
        alert("Failed to connect to backend API.");
    }
}

// Delete Product
async function deleteProduct(prodId) {
    if (!confirm("Are you sure you want to delete this product? All historical transactions remain intact but product will be uncatalogued.")) return;
    try {
        const res = await fetch(`${API_BASE}/products/${prodId}`, {
            method: "DELETE",
            headers: getHeaders()
        });
        if (res.ok) {
            clearAllCaches();
            getCachedProducts(true).then(renderProductsTable);
            reloadAllDashboards();
        }
    } catch (err) {
        alert("Delete request failed.");
    }
}

// ========================================================
// SALES ENTRY TRANSACTION MODAL
// ========================================================

let salesProductsList = [];

// Open Record Sale Modal
function openSaleModal() {
    document.getElementById("sale-modal").classList.add("active");
    loadSaleForm();
}

// Close Record Sale Modal
function closeSaleModal() {
    document.getElementById("sale-modal").classList.remove("active");
}

// Load select options for Record Sale view
async function loadSaleForm() {
    const select = document.getElementById("sale-product-select");
    select.innerHTML = `<option value="">Select item from catalog...</option>`;
    
    try {
        const products = await getCachedProducts();
        salesProductsList = products;
        select.innerHTML += products.map(p => 
            `<option value="${p.id}">${p.name} (Stock: ${p.current_stock})</option>`
        ).join('');
    } catch (e) {
        console.error(e);
    }
}

// Increment/Decrement Sale Quantity Step
function adjustSaleQty(offset) {
    const input = document.getElementById("sale-quantity");
    let val = parseInt(input.value) || 1;
    val = Math.max(1, val + offset);
    input.value = val;
    updateSaleInvoiceTotal();
}

// Update Sale Invoice Box
function handleSaleProductChange() {
    const select = document.getElementById("sale-product-select");
    const pId = parseInt(select.value);
    const billProd = document.getElementById("bill-product-name");
    const billPrice = document.getElementById("bill-unit-price");
    
    if (pId) {
        const prod = salesProductsList.find(p => p.id === pId);
        if (prod) {
            if (billProd) billProd.innerText = prod.name;
            billPrice.innerText = `₹${prod.selling_price.toFixed(2)}`;
            document.getElementById("sale-price-override").placeholder = prod.selling_price.toFixed(2);
        }
    } else {
        if (billProd) billProd.innerText = "Select item...";
        billPrice.innerText = "₹0.00";
        document.getElementById("sale-price-override").placeholder = "";
    }
    updateSaleInvoiceTotal();
}

// Compute live invoice total
function updateSaleInvoiceTotal() {
    const select = document.getElementById("sale-product-select");
    const qty = parseInt(document.getElementById("sale-quantity").value) || 1;
    const override = parseFloat(document.getElementById("sale-price-override").value);
    
    document.getElementById("bill-qty").innerText = qty;
    
    const pId = parseInt(select.value);
    if (!pId) {
        document.getElementById("bill-total-price").innerText = "₹0.00";
        return;
    }
    
    const prod = salesProductsList.find(p => p.id === pId);
    if (prod) {
        const price = !isNaN(override) && override > 0 ? override : prod.selling_price;
        const total = price * qty;
        document.getElementById("bill-total-price").innerText = `₹${total.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
    }
}

// Complete Sale Transaction
async function handleRecordSale(e) {
    e.preventDefault();
    const pId = parseInt(document.getElementById("sale-product-select").value);
    const qty = parseInt(document.getElementById("sale-quantity").value) || 1;
    const override = parseFloat(document.getElementById("sale-price-override").value);
    const payment = document.getElementById("sale-payment").value;
    
    if (!pId) {
        alert("Please choose a product first.");
        return;
    }
    
    const payload = {
        product_id: pId,
        quantity: qty,
        unit_price: !isNaN(override) && override > 0 ? override : null,
        payment_method: payment
    };
    
    try {
        const res = await fetch(`${API_BASE}/sales`, {
            method: "POST",
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });
        
        if (res.ok) {
            alert("Sale recorded successfully!");
            document.getElementById("record-sale-form").reset();
            handleSaleProductChange();
            closeSaleModal();
            clearAllCaches();
            reloadAllDashboards();
            loadProducts(); // refresh catalog details
        } else {
            const err = await res.json();
            alert(`Error: ${err.detail}`);
        }
    } catch (err) {
        alert("Server request failed.");
    }
}

// ========================================================
// BUSINESS INTELLIGENCE & ANALYTICS REPORTS
// ========================================================

// Handle Analytics view selection
function handleReportSelectChange() {
    const reportVal = this.value;
    loadAnalyticsReport(reportVal);
}

// Switch between Analytics sub-reports
function loadAnalyticsReport(reportVal) {
    document.querySelectorAll(".analytics-sub-report").forEach(r => r.classList.remove("active"));
    
    if (reportVal === "sales-trend") {
        document.getElementById("analytics-sales-trend").classList.add("active");
        loadSalesTrendReport();
    } else if (reportVal === "product-turnover") {
        document.getElementById("analytics-product-turnover").classList.add("active");
        loadProductTurnoverReport();
    } else if (reportVal === "forecasts") {
        document.getElementById("analytics-forecasts").classList.add("active");
        loadPredictiveForecastsReport();
    } else if (reportVal === "sales-distribution") {
        document.getElementById("analytics-sales-distribution").classList.add("active");
        loadSalesDistributionReport();
    } else if (reportVal === "stock-sales-ratio") {
        document.getElementById("analytics-stock-sales-ratio").classList.add("active");
        loadStockSalesRatioReport();
    } else if (reportVal === "expenses") {
        document.getElementById("analytics-expenses").classList.add("active");
        loadExpensesLedgerReport();
    } else if (reportVal === "customers") {
        document.getElementById("analytics-customers").classList.add("active");
        loadCustomersAnalyticsReport();
    }
}

// Initialize Analytics view
function loadAnalytics() {
    const reportVal = document.getElementById("report-select").value;
    loadAnalyticsReport(reportVal);
}

// Destroy Chart
function destroyChart(name) {
    if (charts[name]) {
        charts[name].destroy();
        delete charts[name];
    }
}

// Chart Options Helper to style exactly like DemandSense
const getGlobalChartOptions = () => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
        intersect: false,
        mode: 'index'
    },
    plugins: {
        legend: { display: false },
        tooltip: {
            enabled: true,
            backgroundColor: '#090d16',
            titleFont: { family: 'Outfit', size: 11, weight: 'bold' },
            bodyFont: { family: 'Inter', size: 11 },
            borderColor: 'rgba(255,255,255,0.05)',
            borderWidth: 1,
            padding: 8,
            cornerRadius: 6,
            displayColors: false
        }
    },
    scales: {
        x: { grid: { display: false }, ticks: { color: '#64748b', font: { family: 'Outfit', size: 10 } } },
        y: { grid: { color: 'rgba(255, 255, 255, 0.02)' }, ticks: { color: '#64748b', font: { family: 'Outfit', size: 10 } } }
    }
});

// SUB-REPORT 1: Sales Trend Charts
async function loadSalesTrendReport() {
    try {
        const data = await getCachedSales();
        
        // Group by Date for trends
        const dayMap = {};
        data.forEach(s => {
            dayMap[s.date] = (dayMap[s.date] || 0) + s.total_sales;
        });
        const dates = Object.keys(dayMap).sort();
        
        // 1. Sales revenue chart
        destroyChart("revenue");
        const ctxRev = document.getElementById("chart-sales-trend").getContext("2d");
        
        // Glow gradient under line chart
        const revGrad = ctxRev.createLinearGradient(0, 0, 0, 220);
        revGrad.addColorStop(0, 'rgba(99, 102, 241, 0.25)');
        revGrad.addColorStop(1, 'rgba(99, 102, 241, 0.0)');

        charts.revenue = new Chart(ctxRev, {
            type: 'line',
            data: {
                labels: dates,
                datasets: [{
                    label: 'Daily Revenue (₹)',
                    data: dates.map(d => dayMap[d]),
                    borderColor: '#6366f1',
                    borderWidth: 2,
                    backgroundColor: revGrad,
                    fill: true,
                    tension: 0.35,
                    pointRadius: 0,
                    pointHoverRadius: 5,
                    pointHoverBackgroundColor: '#6366f1'
                }]
            },
            options: getGlobalChartOptions()
        });
        
        // 2. Quantity daily chart
        const dayQty = {};
        data.forEach(s => {
            dayQty[s.date] = (dayQty[s.date] || 0) + s.quantity;
        });
        destroyChart("quantity");
        const ctxQty = document.getElementById("chart-sales-qty").getContext("2d");

        // Gradient for bar charts
        const qtyGrad = ctxQty.createLinearGradient(0, 0, 0, 220);
        qtyGrad.addColorStop(0, 'rgba(16, 185, 129, 0.8)');
        qtyGrad.addColorStop(1, 'rgba(16, 185, 129, 0.1)');

        charts.quantity = new Chart(ctxQty, {
            type: 'bar',
            data: {
                labels: dates,
                datasets: [{
                    label: 'Units Sold',
                    data: dates.map(d => dayQty[d]),
                    backgroundColor: qtyGrad,
                    borderRadius: 3
                }]
            },
            options: getGlobalChartOptions()
        });

        // 3. Week-over-Week revenue growth rate line chart
        const weeklyRev = [];
        const labels = [];
        for (let i = 0; i < dates.length; i += 7) {
            const slice = dates.slice(i, i + 7);
            const sum = slice.reduce((acc, d) => acc + dayMap[d], 0);
            weeklyRev.push(sum);
            labels.push(`Week ${Math.floor(i/7) + 1}`);
        }
        const growthRates = [];
        for (let i = 0; i < weeklyRev.length; i++) {
            if (i === 0) {
                growthRates.push(0);
            } else {
                const prev = weeklyRev[i-1] || 1;
                const pct = ((weeklyRev[i] - prev) / prev) * 100;
                growthRates.push(pct);
            }
        }

        destroyChart("salesGrowth");
        const ctxGrowth = document.getElementById("chart-sales-growth").getContext("2d");
        
        const growthGrad = ctxGrowth.createLinearGradient(0, 0, 0, 180);
        growthGrad.addColorStop(0, 'rgba(168, 85, 247, 0.2)');
        growthGrad.addColorStop(1, 'rgba(168, 85, 247, 0.0)');

        charts.salesGrowth = new Chart(ctxGrowth, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Revenue Growth Rate (%)',
                    data: growthRates,
                    borderColor: '#a855f7',
                    borderWidth: 2,
                    backgroundColor: growthGrad,
                    tension: 0.35,
                    pointRadius: 0,
                    pointHoverRadius: 5,
                    pointBackgroundColor: growthRates.map(v => v >= 0 ? '#10b981' : '#ef4444'),
                    fill: true
                }]
            },
            options: getGlobalChartOptions()
        });
    } catch (e) {
        console.error(e);
    }
}

// SUB-REPORT 2: Stock Turnover Table
async function loadProductTurnoverReport() {
    const tbody = document.getElementById("product-turnover-tbody");
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center;">Analyzing turnover...</td></tr>`;
    
    try {
        const res = await fetch(`${API_BASE}/analytics/products`, { headers: getHeaders() });
        if (res.ok) {
            const data = await res.json();
            tbody.innerHTML = data.classifications.map(p => {
                let badgeClass = "badge";
                if (p.classification === "Fast Moving") badgeClass = "badge text-indigo";
                if (p.classification === "Dead Stock") badgeClass = "badge text-danger";
                
                return `
                    <tr>
                        <td><b>${p.product_name}</b></td>
                        <td><span class="${badgeClass}">${p.classification}</span></td>
                        <td>${p.weekly_sales_rate.toFixed(1)} units/wk</td>
                        <td>${p.expected_stockout_days < 0 ? 'Never' : `${p.expected_stockout_days.toFixed(1)} days`}</td>
                        <td><span style="font-weight: 500;">${p.recommendation}</span></td>
                    </tr>
                `;
            }).join('');
        }
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color:#ef4444;">Analysis failed.</td></tr>`;
    }
}

// SUB-REPORT 3: Machine Learning Demand Forecast
async function loadPredictiveForecastsReport() {
    try {
        const res = await fetch(`${API_BASE}/analytics/forecast`, { headers: getHeaders() });
        if (res.ok) {
            cachedForecast = await res.json();
            
            // Populate select dropdown
            const select = document.getElementById("forecast-product-select");
            select.innerHTML = cachedForecast.product_forecasts.map(pf => 
                `<option value="${pf.product_id}">${pf.product_name}</option>`
            ).join('');
            
            renderForecastGraphsAndTables();
        }
    } catch (err) {
        console.error(err);
    }
}

// Renders the specific predictive forecast curve for select dropdown item
function renderForecastGraphsAndTables() {
    if (!cachedForecast) return;
    
    const pId = parseInt(document.getElementById("forecast-product-select").value);
    const pf = cachedForecast.product_forecasts.find(p => p.product_id === pId);
    
    if (pf) {
        // Stats mini widgets
        document.getElementById("forecast-metric-week").innerText = `${Math.ceil(pf.next_week_demand)} units`;
        document.getElementById("forecast-metric-month").innerText = `${Math.ceil(pf.next_month_demand)} units`;
        
        // Render Line forecast chart
        destroyChart("forecastCurve");
        const ctxFore = document.getElementById("chart-forecast").getContext("2d");
        
        const foreGrad = ctxFore.createLinearGradient(0, 0, 0, 220);
        foreGrad.addColorStop(0, 'rgba(168, 85, 247, 0.2)');
        foreGrad.addColorStop(1, 'rgba(168, 85, 247, 0.0)');

        charts.forecastCurve = new Chart(ctxFore, {
            type: 'line',
            data: {
                labels: pf.forecast_points.map(pt => pt.date.substring(5)),
                datasets: [{
                    label: 'Predicted Demand',
                    data: pf.forecast_points.map(pt => pt.forecasted_demand),
                    borderColor: '#a855f7',
                    borderWidth: 2,
                    borderDash: [4, 4],
                    backgroundColor: foreGrad,
                    fill: true,
                    tension: 0.35,
                    pointRadius: 0,
                    pointHoverRadius: 5
                }]
            },
            options: getGlobalChartOptions()
        });
    }
    
    // Expected stockouts table
    const tbody = document.getElementById("forecast-table-tbody");
    tbody.innerHTML = cachedForecast.product_forecasts.map(pf => {
        const stockout = pf.expected_stockout_days;
        let stockoutText = "--";
        if (stockout < 0) {
            stockoutText = "Never";
        } else {
            stockoutText = `${stockout} days`;
        }
        
        return `
            <tr>
                <td><b>${pf.product_name}</b></td>
                <td>${pf.next_week_demand.toFixed(1)} units</td>
                <td><span class="${stockout >= 0 && stockout <= 5 ? 'text-danger' : 'text-muted'}">${stockoutText}</span></td>
            </tr>
        `;
    }).join('');
}

// NEW SUB-REPORT 4: Sales Share & Day Seasonality (Optimized Caches Layer)
async function loadSalesDistributionReport() {
    try {
        const prods = await getCachedProducts();
        const sales = await getCachedSales();
        
        if (prods && sales) {
            // 1. Category distribution share
            const catMap = {};
            sales.forEach(s => {
                const p = prods.find(item => item.id === s.product_id);
                const cat = p ? p.category : 'Accessories';
                catMap[cat] = (catMap[cat] || 0) + s.total_sales;
            });
            
            destroyChart("categoryShare");
            const ctxCat = document.getElementById("chart-category-share").getContext("2d");
            charts.categoryShare = new Chart(ctxCat, {
                type: 'polarArea',
                data: {
                    labels: Object.keys(catMap),
                    datasets: [{
                        data: Object.values(catMap),
                        backgroundColor: ['rgba(99, 102, 241, 0.7)', 'rgba(168, 85, 247, 0.7)', 'rgba(16, 185, 129, 0.7)', 'rgba(245, 158, 11, 0.7)', 'rgba(6, 182, 212, 0.7)'],
                        borderColor: '#090d16',
                        borderWidth: 2
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { position: 'right', labels: { color: '#cbd5e1', font: { family: 'Outfit', size: 10 } } }
                    },
                    scales: {
                        r: { grid: { color: 'rgba(255, 255, 255, 0.02)' }, angleLines: { color: 'rgba(255, 255, 255, 0.02)' }, ticks: { display: false } }
                    }
                }
            });
            
            // 2. Day of week seasonality
            const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
            const dayMap = { 'Monday': 0, 'Tuesday': 0, 'Wednesday': 0, 'Thursday': 0, 'Friday': 0, 'Saturday': 0, 'Sunday': 0 };
            sales.forEach(s => {
                const d = new Date(s.date);
                const dayName = days[d.getDay()];
                dayMap[dayName] = (dayMap[dayName] || 0) + s.total_sales;
            });
            
            destroyChart("weekdaySeasonality");
            const ctxWeek = document.getElementById("chart-weekday-seasonality").getContext("2d");
            
            const weekGrad = ctxWeek.createLinearGradient(0, 0, 0, 220);
            weekGrad.addColorStop(0, 'rgba(99, 102, 241, 0.85)');
            weekGrad.addColorStop(1, 'rgba(99, 102, 241, 0.1)');

            charts.weekdaySeasonality = new Chart(ctxWeek, {
                type: 'bar',
                data: {
                    labels: Object.keys(dayMap),
                    datasets: [{
                        label: 'Revenue by Day (₹)',
                        data: Object.values(dayMap),
                        backgroundColor: weekGrad,
                        borderRadius: 3
                    }]
                },
                options: getGlobalChartOptions()
            });

            // 3. Product-wise sales revenue comparison horizontal bar chart
            const prodRev = {};
            sales.forEach(s => {
                const pName = s.product_name || 'Deleted Product';
                prodRev[pName] = (prodRev[pName] || 0) + s.total_sales;
            });
            const sortedProds = Object.keys(prodRev).map(name => ({
                name,
                revenue: prodRev[name]
            })).sort((a,b) => b.revenue - a.revenue);

            destroyChart("productSalesRevenue");
            const ctxProdRev = document.getElementById("chart-product-sales-revenue").getContext("2d");
            
            const prodGrad = ctxProdRev.createLinearGradient(0, 0, 300, 0); // horizontal gradient
            prodGrad.addColorStop(0, 'rgba(168, 85, 247, 0.15)');
            prodGrad.addColorStop(1, 'rgba(168, 85, 247, 0.85)');

            charts.productSalesRevenue = new Chart(ctxProdRev, {
                type: 'bar',
                data: {
                    labels: sortedProds.map(p => p.name),
                    datasets: [{
                        label: 'Revenue by Product (₹)',
                        data: sortedProds.map(p => p.revenue),
                        backgroundColor: prodGrad,
                        borderRadius: 3
                    }]
                },
                options: {
                    indexAxis: 'y', // horizontal bar chart
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: '#090d16',
                            titleFont: { family: 'Outfit', size: 11, weight: 'bold' },
                            bodyFont: { family: 'Inter', size: 11 }
                        }
                    },
                    scales: {
                        x: { grid: { color: 'rgba(255, 255, 255, 0.02)' }, ticks: { color: '#64748b', font: { family: 'Outfit', size: 10 } } },
                        y: { grid: { display: false }, ticks: { color: '#64748b', font: { family: 'Outfit', size: 10 } } }
                    }
                }
            });
        }
    } catch (e) {
        console.error(e);
    }
}

// NEW SUB-REPORT 5: Inventory Holding vs Sales Turnover Ratio
async function loadStockSalesRatioReport() {
    try {
        const prods = await getCachedProducts();
        const sales = await getCachedSales();
        
        if (prods && sales) {
            const dates = [...new Set(sales.slice(-50).map(s => s.date))].sort().slice(-10);
            
            // For each date, sum sales revenue
            const salesRevByDate = dates.map(d => {
                return sales.filter(s => s.date === d).reduce((sum, s) => sum + s.total_sales, 0);
            });
            
            // Total inventory value (at cost) at each date
            const totalHoldingValue = prods.reduce((sum, p) => sum + (p.purchase_price * p.current_stock), 0);
            const stockHolding = dates.map(() => totalHoldingValue);
            
            destroyChart("stockSalesComparison");
            const ctxComp = document.getElementById("chart-stock-sales-comparison").getContext("2d");
            
            const salesLineGrad = ctxComp.createLinearGradient(0, 0, 0, 260);
            salesLineGrad.addColorStop(0, 'rgba(16, 185, 129, 0.2)');
            salesLineGrad.addColorStop(1, 'rgba(16, 185, 129, 0.0)');

            charts.stockSalesComparison = new Chart(ctxComp, {
                type: 'line',
                data: {
                    labels: dates,
                    datasets: [
                        {
                            label: 'Daily Sales Turnover (₹)',
                            data: salesRevByDate,
                            borderColor: '#10b981',
                            borderWidth: 2,
                            backgroundColor: salesLineGrad,
                            fill: true,
                            yAxisID: 'y_sales',
                            tension: 0.3,
                            pointRadius: 0,
                            pointHoverRadius: 4
                        },
                        {
                            label: 'Stock Holding Capital (₹)',
                            data: stockHolding,
                            borderColor: '#a855f7',
                            borderWidth: 2,
                            borderDash: [5, 5],
                            yAxisID: 'y_stock',
                            tension: 0.1,
                            pointRadius: 0,
                            pointHoverRadius: 0
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: true, labels: { color: '#cbd5e1', font: { family: 'Outfit', size: 10 } } }
                    },
                    scales: {
                        x: { grid: { display: false }, ticks: { color: '#64748b', font: { family: 'Outfit', size: 10 } } },
                        y_sales: {
                            type: 'linear',
                            display: true,
                            position: 'left',
                            title: { display: true, text: 'Sales (₹)', color: '#10b981', font: { family: 'Outfit', size: 10 } },
                            ticks: { color: '#64748b', font: { family: 'Outfit', size: 10 } },
                            grid: { color: 'rgba(255, 255, 255, 0.02)' }
                        },
                        y_stock: {
                            type: 'linear',
                            display: true,
                            position: 'right',
                            title: { display: true, text: 'Inventory Value (₹)', color: '#a855f7', font: { family: 'Outfit', size: 10 } },
                            ticks: { color: '#64748b', font: { family: 'Outfit', size: 10 } },
                            grid: { drawOnChartArea: false }
                        }
                    }
                }
            });
        }
    } catch (e) {
        console.error(e);
    }
}

// SUB-REPORT 6: Expenses ledger
async function loadExpensesLedgerReport() {
    try {
        const expensesList = await getCachedExpenses();
        if (expensesList) {
            // Map categories to totals
            const map = {};
            expensesList.forEach(e => {
                map[e.category] = (map[e.category] || 0.0) + e.amount;
            });
            
            destroyChart("expensesPie");
            const ctxPie = document.getElementById("chart-expenses-pie").getContext("2d");
            charts.expensesPie = new Chart(ctxPie, {
                type: 'doughnut',
                data: {
                    labels: Object.keys(map),
                    datasets: [{
                        data: Object.values(map),
                        backgroundColor: ['#6366f1', '#10b981', '#ef4444', '#f59e0b', '#06b6d4'],
                        borderWidth: 2,
                        borderColor: '#090d16'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { position: 'right', labels: { color: '#cbd5e1', font: { family: 'Outfit', size: 10 } } }
                    }
                }
            });
        }
    } catch (e) {
        console.error(e);
    }
}

// Record operations ledger expense
document.getElementById("add-expense-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
        category: document.getElementById("expense-category").value,
        amount: parseFloat(document.getElementById("expense-amount").value),
        date: document.getElementById("expense-date").value,
        description: document.getElementById("expense-desc").value || ""
    };
    
    try {
        const res = await fetch(`${API_BASE}/expenses`, {
            method: "POST",
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });
        if (res.ok) {
            alert("Expenditure recorded in ledger!");
            document.getElementById("add-expense-form").reset();
            clearAllCaches();
            getCachedExpenses(true).then(loadExpensesLedgerReport);
            reloadAllDashboards();
        }
    } catch (err) {
        alert("Failed to save expenditure.");
    }
});

// SUB-REPORT 7: Customers co-purchasing patterns
async function loadCustomersAnalyticsReport() {
    try {
        const res = await fetch(`${API_BASE}/analytics/customers`, { headers: getHeaders() });
        if (res.ok) {
            const data = await res.json();
            
            destroyChart("customersPatterns");
            const ctxPatterns = document.getElementById("chart-customers-patterns").getContext("2d");
            
            const custGrad = ctxPatterns.createLinearGradient(0, 0, 0, 220);
            custGrad.addColorStop(0, 'rgba(6, 182, 212, 0.8)');
            custGrad.addColorStop(1, 'rgba(6, 182, 212, 0.1)');

            charts.customersPatterns = new Chart(ctxPatterns, {
                type: 'bar',
                data: {
                    labels: data.purchase_patterns.map(p => p.day.substring(0,3)),
                    datasets: [{
                        label: 'Revenue (₹)',
                        data: data.purchase_patterns.map(p => p.revenue),
                        backgroundColor: custGrad,
                        borderRadius: 3
                    }]
                },
                options: getGlobalChartOptions()
            });
            
            // Co-purchase table
            const affinityTbody = document.getElementById("customer-affinity-tbody");
            affinityTbody.innerHTML = data.affinity_analysis.slice(0, 5).map(a => {
                return `
                    <tr>
                        <td><b>${a.product_a}</b> + <b>${a.product_b}</b></td>
                        <td>${a.support_count} sales</td>
                    </tr>
                `;
            }).join('');
        }
    } catch (e) {
        console.error(e);
    }
}

// ========================================================
// SYSTEM SETTINGS VIEW
// ========================================================

async function loadSettingsView() {
    try {
        // Set profile info
        if (currentUser) {
            document.getElementById("settings-biz-name").innerText = currentUser.business.name;
            document.getElementById("settings-biz-cat").innerText = currentUser.business.category;
            document.getElementById("settings-biz-addr").innerText = currentUser.business.address || "Silicon Valley Warehouse";
            document.getElementById("settings-owner-name").innerText = currentUser.full_name;
        }

        // Fetch supplier delays
        const res = await fetch("/api/supplier-delays", { headers: getHeaders() });
        if (res.ok) {
            const data = await res.json();
            const container = document.getElementById("supplier-delays-list");
            if (data.length === 0) {
                container.innerHTML = `<p style="color:var(--text-muted); font-size:0.85rem;">No active supplier delays.</p>`;
                return;
            }

            // Estimate delay impact based on cached products and daily rates
            const totalDelayCost = data.reduce((acc, d) => {
                // Find products affected (simple containment check)
                const affected = (cacheProducts || []).filter(p => d.affected_products.toLowerCase().includes(p.name.toLowerCase()));
                const lossRate = affected.reduce((sum, p) => sum + (getProductWeeklySalesRate(p.id) / 7 * p.selling_price), 0);
                return acc + (lossRate * d.delay_days);
            }, 0);

            container.innerHTML = `
                <div style="background:rgba(239,68,68,0.05); border:1px solid rgba(239,68,68,0.15); border-radius:12px; padding:14px; margin-bottom:16px;">
                    <span style="font-size:0.75rem; text-transform:uppercase; font-weight:700; color:#ef4444; letter-spacing:0.05em;">Estimated Revenue Risk</span>
                    <h4 style="font-size:1.35rem; font-weight:800; color:#ef4444; margin-top:2px;">₹${totalDelayCost.toLocaleString(undefined, {maximumFractionDigits:0})}</h4>
                    <p style="font-size:0.7rem; color:var(--text-secondary); margin-top:4px;">Estimated sales lost during supply backlog buffer periods.</p>
                </div>
            `;

            container.innerHTML += data.map(d => `
                <div class="glass-card" style="padding:16px; margin-bottom:8px; border-radius:12px; display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.01);">
                    <div>
                        <b style="font-size:0.95rem; color:#fff;">${d.supplier_name}</b>
                        <span style="display:block; font-size:0.75rem; color:var(--text-muted); margin-top:2px;">Affects: ${d.affected_products}</span>
                    </div>
                    <span class="badge text-danger" style="font-size:0.85rem; font-weight:700; background:rgba(239,68,68,0.1); color:#ef4444; border:1px solid rgba(239,68,68,0.2);">${d.delay_days} days buffer</span>
                </div>
            `).join('');
        }
    } catch (e) {
        console.error("Failed to load settings delays", e);
    }
}

// Open Delay Modal
function openDelayModal() {
    document.getElementById("delay-modal").classList.add("active");
}

// Close Delay Modal
function closeDelayModal() {
    document.getElementById("delay-modal").classList.remove("active");
}

// Handle Add Delay alert
async function handleAddDelaySubmit(e) {
    e.preventDefault();
    const payload = {
        supplier_name: document.getElementById("delay-supplier-name").value,
        delay_days: parseInt(document.getElementById("delay-days-count").value) || 5,
        affected_products: document.getElementById("delay-affected-products").value
    };
    
    try {
        const res = await fetch("/api/supplier-delays", {
            method: "POST",
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });
        if (res.ok) {
            alert("Supplier logistics delay recorded!");
            document.getElementById("add-delay-form").reset();
            closeDelayModal();
            clearAllCaches();
            loadSettingsView();
            reloadAllDashboards();
        } else {
            const err = await res.json();
            alert(`Error: ${err.detail}`);
        }
    } catch (err) {
        alert("Failed to save delay buffer.");
    }
}

// ========================================================
// AI FORECASTING AGENT WORKSPACE
// ========================================================

// Load summary metrics for Forecast Agent Panel
async function updateForecastKPIs() {
    try {
        const res = await fetch("/api/public/summary");
        if (res.ok) {
            const data = await res.json();
            
            const totalEl = document.getElementById("agent-total-skus");
            const lowEl = document.getElementById("agent-low-stock");
            const delayValEl = document.getElementById("agent-logistics-value");
            const delayDescEl = document.getElementById("agent-logistics-desc");
            
            if (totalEl) totalEl.innerText = data.total_skus;
            if (lowEl) lowEl.innerText = data.low_stock_count;
            
            if (data.supplier_delay_days > 0) {
                if (delayValEl) {
                    delayValEl.innerText = `${data.supplier_delay_days}d Delay`;
                    delayValEl.style.color = "#f59e0b";
                }
                if (delayDescEl) delayDescEl.innerText = `${data.supplier_name.split(' ')[0]} delay`;
            } else {
                if (delayValEl) {
                    delayValEl.innerText = "0 Delays";
                    delayValEl.style.color = "#94a3b8";
                }
                if (delayDescEl) delayDescEl.innerText = "All logistics active";
            }
        }
    } catch (err) {
        console.warn("Failed to fetch public summary stats.", err);
    }
}

// Stream forecasting optimization
async function runForecastOptimization() {
    const btn = document.getElementById("run-agent-forecast-btn");
    const output = document.getElementById("agent-forecast-output");
    const errPanel = document.getElementById("agent-error-panel");
    const lastRun = document.getElementById("agent-last-run");
    
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="refresh-cw" class="spinner" style="width:14px; height:14px;"></i> Optimizing Inventory...`;
    lucide.createIcons();
    errPanel.style.display = "none";
    
    try {
        const response = await fetch("/api/forecast", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                query: "What should I reorder today? Take into account current stock, 30 day sales, and supplier delays."
            })
        });
        
        if (response.ok) {
            const result = await response.json();
            output.innerHTML = marked.parse(result.forecast);
            if (lastRun) {
                const now = new Date();
                lastRun.innerText = `Last optimization run: ${now.toLocaleTimeString()}`;
            }
            lucide.createIcons();
        } else {
            throw new Error("Forecasting agent returned an error status.");
        }
    } catch (e) {
        console.error(e);
        errPanel.style.display = "block";
        errPanel.innerText = "Failed to generate optimized forecast report. Verify the backend is running.";
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<i data-lucide="play" style="width: 14px; height: 14px;"></i> Run Forecasting optimization`;
        lucide.createIcons();
    }
}
