import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("pos.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    role TEXT CHECK(role IN ('owner', 'cashier'))
  );

  CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    contact TEXT
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT UNIQUE,
    name TEXT,
    price REAL,
    cost_price REAL,
    stock INTEGER,
    min_stock INTEGER,
    supplier_id INTEGER,
    FOREIGN KEY(supplier_id) REFERENCES suppliers(id)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    total REAL,
    tax REAL,
    discount REAL,
    payment_method TEXT,
    user_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS transaction_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_id INTEGER,
    product_id INTEGER,
    quantity INTEGER,
    price REAL,
    FOREIGN KEY(transaction_id) REFERENCES transactions(id),
    FOREIGN KEY(product_id) REFERENCES products(id)
  );
`);

// Seed initial user if not exists
const adminExists = db.prepare("SELECT count(*) as count FROM users WHERE username = ?").get("admin") as { count: number };
if (adminExists.count === 0) {
  db.prepare("INSERT INTO users (username, password, role) VALUES (?, ?, ?)").run("admin", "admin", "owner");
  db.prepare("INSERT INTO users (username, password, role) VALUES (?, ?, ?)").run("kasir1", "kasir1", "cashier");
}

// Seed some products if empty
const productCount = db.prepare("SELECT count(*) as count FROM products").get() as { count: number };
if (productCount.count === 0) {
    db.prepare("INSERT INTO products (sku, name, price, cost_price, stock, min_stock) VALUES (?, ?, ?, ?, ?, ?)").run("SKU001", "Kopi Arabica 250g", 85000, 60000, 50, 5);
    db.prepare("INSERT INTO products (sku, name, price, cost_price, stock, min_stock) VALUES (?, ?, ?, ?, ?, ?)").run("SKU002", "Susu UHT 1L", 22000, 18000, 20, 10);
    db.prepare("INSERT INTO products (sku, name, price, cost_price, stock, min_stock) VALUES (?, ?, ?, ?, ?, ?)").run("SKU003", "Gula Pasir 1kg", 15000, 12000, 100, 20);
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // API Routes - MUST be before Vite middleware
  app.post("/api/login", (req, res) => {
    let { username, password } = req.body;
    username = username?.trim();
    password = password?.trim();
    console.log("Login attempt:", { username });
    try {
      const user = db.prepare("SELECT id, username, role FROM users WHERE username = ? AND password = ?").get(username, password) as any;
      if (user) {
        console.log("Login success:", user.username);
        res.json(user);
      } else {
        console.log("Login failed: Invalid credentials for", username);
        res.status(401).json({ error: "Invalid credentials" });
      }
    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/products", (req, res) => {
    const products = db.prepare("SELECT * FROM products").all();
    res.json(products);
  });

  app.get("/api/products/search", (req, res) => {
    const { q } = req.query;
    const products = db.prepare("SELECT * FROM products WHERE sku LIKE ? OR name LIKE ?").all(`%${q}%`, `%${q}%`);
    res.json(products);
  });

  app.post("/api/transactions", (req, res) => {
    const { items, total, tax, discount, payment_method, user_id } = req.body;

    const transaction = db.transaction(() => {
      // 1. Create transaction record
      const result = db.prepare(
        "INSERT INTO transactions (total, tax, discount, payment_method, user_id) VALUES (?, ?, ?, ?, ?)"
      ).run(total, tax, discount, payment_method, user_id);

      const transactionId = result.lastInsertRowid;

      // 2. Process items and update stock
      for (const item of items) {
        // Check stock
        const product = db.prepare("SELECT stock FROM products WHERE id = ?").get(item.id) as any;
        if (product.stock < item.quantity) {
          throw new Error(`Stok tidak mencukupi untuk ${item.name}`);
        }

        // Update stock
        db.prepare("UPDATE products SET stock = stock - ? WHERE id = ?").run(item.quantity, item.id);

        // Record item
        db.prepare(
          "INSERT INTO transaction_items (transaction_id, product_id, quantity, price) VALUES (?, ?, ?, ?)"
        ).run(transactionId, item.id, item.quantity, item.price);
      }

      return transactionId;
    });

    try {
      const id = transaction();
      res.json({ success: true, transactionId: id });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get("/api/reports/dashboard", (req, res) => {
    const today = new RegExp('^' + new Date().toISOString().split('T')[0]);

    // Simple daily stats
    const transactions = db.prepare(`
      SELECT t.*,
             (SELECT SUM(ti.quantity * p.cost_price)
              FROM transaction_items ti
              JOIN products p ON ti.product_id = p.id
              WHERE ti.transaction_id = t.id) as total_cost
      FROM transactions t
      WHERE t.created_at >= date('now', 'start of day')
    `).all() as any[];

    const grossRevenue = transactions.reduce((acc, t) => acc + t.total, 0);
    const totalCost = transactions.reduce((acc, t) => acc + (t.total_cost || 0), 0);
    const netProfit = grossRevenue - totalCost;

    const lowStock = db.prepare("SELECT * FROM products WHERE stock <= min_stock").all();

    res.json({
      grossRevenue,
      netProfit,
      transactionCount: transactions.length,
      lowStockCount: lowStock.length,
      lowStockItems: lowStock
    });
  });

  // BisnisBuddy Data Context Helper
  app.get("/api/ai/context", (req, res) => {
    const products = db.prepare("SELECT name, stock, min_stock, price FROM products").all();
    const sales = db.prepare(`
        SELECT p.name, SUM(ti.quantity) as total_sold
        FROM transaction_items ti
        JOIN products p ON ti.product_id = p.id
        GROUP BY p.id
        ORDER BY total_sold DESC
        LIMIT 5
    `).all();

    const todaySales = db.prepare("SELECT SUM(total) as total FROM transactions WHERE created_at >= date('now', 'start of day')").get() as any;

    res.json({
        inventory: products,
        topSelling: sales,
        todayRevenue: todaySales.total || 0
    });
  });

  app.post("/api/ai/chat", async (req, res) => {
    const { message, context, apiKey } = req.body;
    console.log("AI Chat Request:", { message, context, hasApiKey: !!apiKey });
    try {
        const { getBisnisBuddyResponse } = await import("./src/services/geminiService.js");
        const response = await getBisnisBuddyResponse(message, context, apiKey);
        console.log("AI Response:", response);
        res.json({ response });
    } catch (error) {
        console.error("AI Chat Error:", error);
        res.status(500).json({ error: "AI failed" });
    }
  });

  app.post("/api/ai/validate-key", async (req, res) => {
    const { apiKey } = req.body;
    console.log("Validate Key Request:", { hasApiKey: !!apiKey, keyPrefix: apiKey ? apiKey.substring(0, 10) : 'none' });
    
    if (!apiKey) {
      return res.status(400).json({ valid: false, error: "API Key diperlukan" });
    }

    try {
      // Test the API key using gemini-1.5-flash model
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: "Hello" }] }]
          })
        }
      );

      const data = await response.json();
      console.log("Validate Key Response:", { status: response.status, valid: !!data });

      if (response.ok) {
        res.json({ valid: true, message: "API Key valid" });
      } else {
        const errorMsg = data.error?.message || "API Key tidak valid";
        // Check if it's a quota error - API key is valid but quota exceeded
        if (errorMsg.includes("quota") || errorMsg.includes("RESOURCE_EXHAUSTED")) {
          console.log("API Key valid but quota exceeded");
          res.json({ 
            valid: true, 
            message: "API Key valid, tetapi kuota gratis habis. Silakan upgrade ke plan berbayar.",
            quotaExceeded: true
          });
        } else {
          res.status(401).json({ valid: false, error: errorMsg });
        }
      }
    } catch (error: any) {
      console.error("Validate Key Error:", error);
      res.status(500).json({ valid: false, error: "Gagal validasi API Key: " + error.message });
    }
  });

  // Vite middleware for development - MUST be after API routes
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
