# backend/db_seeder.py
import random
import numpy as np
from datetime import datetime, date, timedelta
from sqlalchemy.orm import Session
import bcrypt
from backend.database import Base, engine
from backend.models import User, BusinessProfile, Product, Sale, Customer, Expense, Notification, SupplierDelay

def hash_password(password: str) -> str:
    password_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password_bytes, salt)
    return hashed.decode('utf-8')

def seed_db(db: Session):
    # Create tables if they do not exist
    Base.metadata.create_all(bind=engine)
    
    # Check if user already exists
    admin_user = db.query(User).filter(User.email == "manager@stocksense.com").first()
    if admin_user:
        # Clear existing data to ensure fresh, consistent seed
        db.query(Notification).delete()
        db.query(SupplierDelay).delete()
        db.query(Expense).delete()
        db.query(Sale).delete()
        db.query(Customer).delete()
        db.query(Product).delete()
        db.query(BusinessProfile).delete()
        db.query(User).delete()
        db.commit()
        
    print("Seeding database...")
    
    # 1. Create Business Owner User
    hashed_pwd = hash_password("password123")
    owner = User(
        email="manager@stocksense.com",
        hashed_password=hashed_pwd,
        full_name="Alex Mercer"
    )
    db.add(owner)
    db.commit()
    db.refresh(owner)
    
    # 2. Create Business Profile
    business = BusinessProfile(
        user_id=owner.id,
        name="Apex Tech Supplies",
        category="Electronics",
        address="100 Tech Venture Way, Silicon Valley",
        phone="+1 (555) 543-9876"
    )
    db.add(business)
    db.commit()
    db.refresh(business)
    
    # 3. Create Products
    products_to_seed = [
        # name, category, purchase_price, selling_price, current_stock, min_reorder, supplier_name, supplier_contact
        ("Wireless Mouse", "Accessories", 15.00, 29.99, 50, 60, "Logitech Distributors", "orders@logitech.com"),
        ("Mechanical Keyboard", "Accessories", 45.00, 89.99, 8, 15, "Keychron Wholesale", "sales@keychron.com"),
        ("USB-C Hub", "Accessories", 20.00, 39.99, 120, 50, "Anker Supply Co.", "wholesale@anker.com"),
        ("Noise Cancelling Headphones", "Audio", 95.00, 199.99, 12, 15, "AudioSource Ltd.", "b2b@audiosource.com"),
        ("Dual-Band WiFi Router", "Networking", 40.00, 79.99, 18, 15, "NetLink Inc.", "sales@netlink.com"),
        ("27\" 4K Monitor", "Monitors", 180.00, 299.99, 6, 10, "ViewSonic Distribution", "orders@viewsonic.com"),
        ("Ergonomic Office Chair", "Furniture", 110.00, 189.99, 4, 6, "Steelcase Partners", "b2b@steelcase.com"),
        ("Webcam 1080p HD", "Accessories", 25.00, 49.99, 24, 15, "Anker Supply Co.", "wholesale@anker.com"),
        ("External SSD 1TB", "Storage", 55.00, 99.99, 40, 20, "Crucial Wholesales", "orders@crucial.com"),
        ("USB Flash Drive 64GB", "Storage", 4.50, 9.99, 150, 40, "Crucial Wholesales", "orders@crucial.com"),
        ("Bluetooth Speaker", "Audio", 30.00, 59.99, 3, 10, "AudioSource Ltd.", "b2b@audiosource.com"),
        ("LED Desk Lamp", "Furniture", 12.00, 24.99, 5, 12, "EcoClean Inc.", "desks@ecoclean.com"),
        ("Laptop Backpack", "Accessories", 22.00, 44.99, 30, 15, "SoftTissue Corp.", "bags@softtissue.com"),
        ("Smart Power Strip", "Accessories", 10.00, 19.99, 2, 12, "EcoClean Inc.", "power@ecoclean.com"),
        ("Wireless Charger Stand", "Accessories", 12.00, 24.99, 18, 15, "Anker Supply Co.", "wholesale@anker.com")
    ]
    
    db_products = []
    for p in products_to_seed:
        product = Product(
            business_id=business.id,
            name=p[0],
            category=p[1],
            purchase_price=p[2],
            selling_price=p[3],
            current_stock=p[4],
            min_reorder_qty=p[5],
            supplier_name=p[6],
            supplier_contact=p[7]
        )
        db.add(product)
        db_products.append(product)
        
    db.commit()
    
    # Refresh to retrieve product IDs
    for p in db_products:
        db.refresh(p)
        
    product_dict = {p.name: p for p in db_products}
    
    # 4. Create Customers
    customers_to_seed = [
        # name, phone, segment
        ("Homer Simpson", "+1 (555) 742-0199", "Loyal"),
        ("Marge Simpson", "+1 (555) 742-0198", "Loyal"),
        ("Ned Flanders", "+1 (555) 742-1354", "Regular"),
        ("Moe Szyslak", "+1 (555) 123-4567", "Occasional"),
        ("Barney Gumble", "+1 (555) 765-4321", "Occasional"),
        ("Apu Nahasapeemapetilon", "+1 (555) 999-8888", "Regular"),
        ("Seymour Skinner", "+1 (555) 111-2222", "Regular"),
        ("Milhouse Van Houten", "+1 (555) 333-4444", "New"),
        ("Clancy Wiggum", "+1 (555) 555-5555", "Occasional"),
        ("Charles Burns", "+1 (555) 000-0001", "New")
    ]
    
    db_customers = []
    for c in customers_to_seed:
        customer = Customer(
            business_id=business.id,
            name=c[0],
            phone=c[1],
            segment=c[2]
        )
        db.add(customer)
        db_customers.append(customer)
        
    db.commit()
    for c in db_customers:
        db.refresh(c)
        
    # 5. Create Sales (History of 120 Days)
    end_date = datetime.utcnow().date()
    start_date = end_date - timedelta(days=120)
    
    print("Generating 120 days of sales transactions...")
    
    # Sales parameters per product to make the trends look realistic
    # (base_qty, trend_type, trend_slope, weekday_seasonality)
    p_params = {
        "Wireless Mouse": (12, 'stable', 0.0, [0.8, 0.8, 0.9, 1.0, 1.2, 1.5, 1.3]),
        "Mechanical Keyboard": (7, 'stable', 0.0, [0.9, 0.9, 0.9, 1.0, 1.1, 1.4, 1.1]),
        "USB-C Hub": (8, 'up', 0.04, [0.8, 0.9, 0.9, 1.0, 1.3, 1.6, 1.4]), # Growing demand
        "Noise Cancelling Headphones": (6, 'stable', 0.0, [0.9, 0.9, 0.9, 1.0, 1.1, 1.3, 1.1]),
        "Dual-Band WiFi Router": (5, 'stable', 0.0, [0.8, 0.9, 0.9, 1.0, 1.2, 1.5, 1.2]),
        "27\" 4K Monitor": (8, 'stable', 0.0, [0.8, 0.8, 0.9, 1.0, 1.3, 1.5, 1.4]),
        "Ergonomic Office Chair": (2, 'stable', 0.0, [0.9, 0.9, 0.9, 1.0, 1.1, 1.2, 1.1]),
        "Webcam 1080p HD": (3, 'stable', 0.0, [0.9, 0.9, 0.9, 1.0, 1.1, 1.2, 1.1]),
        "External SSD 1TB": (10, 'stable', 0.0, [0.8, 0.9, 0.9, 1.0, 1.3, 1.5, 1.3]),
        "USB Flash Drive 64GB": (12, 'stable', 0.0, [0.9, 0.9, 1.0, 1.0, 1.1, 1.2, 1.0]),
        "Bluetooth Speaker": (4, 'stable', 0.0, [0.9, 0.9, 0.9, 1.0, 1.1, 1.3, 1.1]),
        "LED Desk Lamp": (3, 'stable', 0.0, [0.9, 0.9, 0.9, 1.0, 1.1, 1.3, 1.1]),
        "Laptop Backpack": (3, 'stable', 0.0, [0.9, 0.9, 0.9, 1.0, 1.1, 1.2, 1.0]),
        "Smart Power Strip": (4, 'down', -0.02, [0.9, 0.9, 0.9, 1.0, 1.2, 1.4, 1.1]), # Declining demand
        "Wireless Charger Stand": (6, 'stable', 0.0, [0.7, 0.8, 0.8, 1.0, 1.4, 1.7, 1.5])
    }
    
    current_date = start_date
    sales_to_add = []
    
    while current_date <= end_date:
        w_day = current_date.weekday()
        days_from_start = (current_date - start_date).days
        
        # Calculate daily sales transactions
        for p_name, p_obj in product_dict.items():
            base, trend, slope, weekday_mult = p_params[p_name]
            
            # Apply growth/declining trend
            trend_mult = 1.0
            if trend == 'up':
                trend_mult = 1.0 + (slope * (days_from_start / 30.0))
            elif trend == 'down':
                trend_mult = max(0.2, 1.0 + (slope * (days_from_start / 30.0)))
                
            day_mult = weekday_mult[w_day]
            
            # Expected qty
            expected_qty = base * trend_mult * day_mult
            # Add some Poisson-like random variations
            qty_sold = int(np.random.poisson(expected_qty))
            
            if qty_sold > 0:
                # We split the sales into multiple separate transactions during the day
                num_txns = max(1, qty_sold // 4)
                tx_qtys = [qty_sold // num_txns] * num_txns
                tx_qtys[0] += qty_sold % num_txns
                
                for q in tx_qtys:
                    if q == 0:
                        continue
                        
                    # Customer assignment (60% chance to associate with a known customer)
                    cust = None
                    if random.random() < 0.6:
                        cust = random.choice(db_customers)
                        
                    # Payments: Card, Cash, UPI
                    pay_method = random.choice(["Cash", "Card", "Mobile UPI"])
                    
                    # Create Sale
                    total_sales = float(q * p_obj.selling_price)
                    sale = Sale(
                        business_id=business.id,
                        product_id=p_obj.id,
                        customer_id=cust.id if cust else None,
                        quantity=q,
                        unit_price=p_obj.selling_price,
                        total_sales=total_sales,
                        date=current_date,
                        payment_method=pay_method
                    )
                    sales_to_add.append(sale)
                    
                    # Mouse & Keyboard Affinity: 40% of keyboard purchases also buy Wireless Mouse!
                    if p_name == "Mechanical Keyboard" and random.random() < 0.4:
                        mouse_obj = product_dict["Wireless Mouse"]
                        mouse_qty = 1
                        mouse_total = float(mouse_qty * mouse_obj.selling_price)
                        mouse_sale = Sale(
                            business_id=business.id,
                            product_id=mouse_obj.id,
                            customer_id=cust.id if cust else None,
                            quantity=mouse_qty,
                            unit_price=mouse_obj.selling_price,
                            total_sales=mouse_total,
                            date=current_date,
                            payment_method=pay_method
                        )
                        sales_to_add.append(mouse_sale)

        current_date += timedelta(days=1)
        
    db.add_all(sales_to_add)
    db.commit()
    print(f"Seeded {len(sales_to_add)} sales transactions.")
    
    # 6. Create Expenses (Monthly rent/utilities, weekly inventory refills)
    print("Generating expense history...")
    current_date = start_date
    expenses_to_add = []
    
    while current_date <= end_date:
        # Rent (1st of month)
        if current_date.day == 1:
            expenses_to_add.append(Expense(
                business_id=business.id,
                date=current_date,
                category="Rent",
                amount=2000.0,
                description="Monthly Office Space Lease"
            ))
            
        # Utilities (5th of month)
        if current_date.day == 5:
            expenses_to_add.append(Expense(
                business_id=business.id,
                date=current_date,
                category="Utilities",
                amount=random.uniform(400.0, 550.0),
                description="Power, Fiber Internet, and Server Bill"
            ))
            
        # Salaries (28th of month)
        if current_date.day == 28:
            expenses_to_add.append(Expense(
                business_id=business.id,
                date=current_date,
                category="Salaries",
                amount=1500.0,
                description="Staff Wages"
            ))
            
        # Weekly supplier purchasing refills (every Tuesday)
        if current_date.weekday() == 1:
            # Generate invoice for inventory purchase
            refill_amount = random.uniform(1500.0, 3000.0)
            expenses_to_add.append(Expense(
                business_id=business.id,
                date=current_date,
                category="Inventory Purchasing",
                amount=round(refill_amount, 2),
                description="Weekly Restock - Invoice Refills"
            ))
            
        current_date += timedelta(days=1)
        
    db.add_all(expenses_to_add)
    db.commit()
    print(f"Seeded {len(expenses_to_add)} expense records.")
    
    # 7. Create Supplier Delays
    print("Generating supplier delays...")
    delays = [
        SupplierDelay(
            business_id=business.id,
            supplier_name="Keychron Wholesale",
            delay_days=5,
            affected_products="Mechanical Keyboard"
        ),
        SupplierDelay(
            business_id=business.id,
            supplier_name="ViewSonic Distribution",
            delay_days=3,
            affected_products="27\" 4K Monitor"
        )
    ]
    db.add_all(delays)
    db.commit()
    print("Seeded supplier delays.")
    
    # 8. Create Smart Notifications (Initial alerts)
    print("Generating initial notifications...")
    notifications = [
        Notification(
            business_id=business.id,
            message="Smart Power Strip stock level is low (2 units left). Reorder recommended.",
            type="low_stock",
            date=end_date,
            is_read=False
        ),
        Notification(
            business_id=business.id,
            message="Mechanical Keyboard stock level is low (8 units left). Reorder recommended.",
            type="low_stock",
            date=end_date,
            is_read=False
        ),
        Notification(
            business_id=business.id,
            message="USB-C Hub demand has increased by 32% this month. Restock recommended.",
            type="demand_increase",
            date=end_date,
            is_read=False
        ),
        Notification(
            business_id=business.id,
            message="Weekly inventory forecasting models updated successfully. 5 replenishment actions suggested.",
            type="forecast_update",
            date=end_date - timedelta(days=1),
            is_read=True
        )
    ]
    db.add_all(notifications)
    db.commit()
    print("Database seeding completed successfully.")

if __name__ == "__main__":
    from backend.database import SessionLocal
    db_session = SessionLocal()
    try:
        seed_db(db_session)
    finally:
        db_session.close()
