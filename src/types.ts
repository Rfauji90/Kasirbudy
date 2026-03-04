export interface User {
  id: number;
  username: string;
  role: 'owner' | 'cashier';
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  price: number;
  cost_price: number;
  stock: number;
  min_stock: number;
}

export interface CartItem extends Product {
  quantity: number;
}

export interface DashboardData {
  grossRevenue: number;
  netProfit: number;
  transactionCount: number;
  lowStockCount: number;
  lowStockItems: Product[];
}
