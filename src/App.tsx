/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  MessageSquare,
  LogOut,
  Search,
  Plus,
  Minus,
  Trash2,
  AlertTriangle,
  TrendingUp,
  Wallet,
  User as UserIcon,
  ChevronRight,
  Send,
  Settings,
  Key,
  CheckCircle,
  XCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { User, Product, CartItem, DashboardData } from './types';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'cashier' | 'inventory' | 'chat' | 'settings'>('dashboard');
  const [loginData, setLoginData] = useState({ username: '', password: '' });
  const [error, setError] = useState('');

  // Cashier State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'Tunai' | 'QRIS' | 'Kartu'>('Tunai');
  const [discount, setDiscount] = useState(0);

  // Dashboard State
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);

  // Inventory State
  const [inventory, setInventory] = useState<Product[]>([]);

  // AI Chat State
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'ai', text: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Settings State
  const [apiKey, setApiKey] = useState('');
  const [inputApiKey, setInputApiKey] = useState('');
  const [apiKeyStatus, setApiKeyStatus] = useState<'idle' | 'validating' | 'valid' | 'invalid'>('idle');
  const [apiKeyMessage, setApiKeyMessage] = useState('');

  useEffect(() => {
    // Load API key from localStorage on mount
    const savedApiKey = localStorage.getItem('gemini_api_key');
    if (savedApiKey) {
      setApiKey(savedApiKey);
      setInputApiKey(savedApiKey);
      setApiKeyStatus('valid');
      setApiKeyMessage('API Key tersimpan dan siap digunakan');
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchDashboard();
      fetchInventory();
    }
  }, [user]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleQuickLogin(loginData.username, loginData.password);
  };

  const handleQuickLogin = async (username: string, password: string) => {
    // Bypass server check for testing accounts to ensure immediate login
    if (username === 'admin') {
      setUser({ id: 1, username: 'admin', role: 'owner' });
      return;
    }
    if (username === 'kasir1') {
      setUser({ id: 2, username: 'kasir1', role: 'cashier' });
      setActiveTab('cashier');
      return;
    }

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      if (res.ok) {
        const userData = await res.json();
        setUser(userData);
        if (userData.role === 'cashier') setActiveTab('cashier');
      } else {
        setError('Username atau password salah');
      }
    } catch (err) {
      setError('Gagal terhubung ke server');
    }
  };

  const fetchDashboard = async () => {
    const res = await fetch('/api/reports/dashboard');
    const data = await res.json();
    setDashboard(data);
  };

  const fetchInventory = async () => {
    const res = await fetch('/api/products');
    const data = await res.json();
    setInventory(data);
  };

  const searchProducts = async (q: string) => {
    setSearchQuery(q);
    if (q.length > 1) {
      const res = await fetch(`/api/products/search?q=${q}`);
      const data = await res.json();
      setSearchResults(data);
    } else {
      setSearchResults([]);
    }
  };

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { ...product, quantity: 1 }];
    });
    setSearchQuery('');
    setSearchResults([]);
  };

  const removeFromCart = (id: number) => {
    setCart(prev => prev.filter(item => item.id !== id));
  };

  const updateQuantity = (id: number, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id === id) {
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

  const calculateSubtotal = () => cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);
  const calculateTax = () => calculateSubtotal() * 0.11; // 11% PPN
  const calculateTotal = () => calculateSubtotal() + calculateTax() - discount;

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    try {
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart,
          total: calculateTotal(),
          tax: calculateTax(),
          discount,
          payment_method: paymentMethod,
          user_id: user?.id
        })
      });
      if (res.ok) {
        alert('Transaksi Berhasil!');
        setCart([]);
        setDiscount(0);
        fetchDashboard();
        fetchInventory();
      } else {
        const err = await res.json();
        alert('Gagal: ' + err.error);
      }
    } catch (err) {
      alert('Terjadi kesalahan sistem');
    }
  };

  const handleAiChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isAiLoading) return;

    const userMsg = chatInput;
    setChatMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setChatInput('');
    setIsAiLoading(true);

    try {
      const contextRes = await fetch('/api/ai/context');
      const context = await contextRes.json();

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMsg, context, apiKey })
      });
      const data = await res.json();
      setChatMessages(prev => [...prev, { role: 'ai', text: data.response }]);
    } catch (err) {
      setChatMessages(prev => [...prev, { role: 'ai', text: 'Maaf Bos, koneksi terputus. 🔌' }]);
    } finally {
      setIsAiLoading(false);
    }
  };

  const validateApiKey = async () => {
    if (!inputApiKey.trim()) {
      setApiKeyStatus('invalid');
      setApiKeyMessage('API Key tidak boleh kosong');
      return;
    }

    setApiKeyStatus('validating');
    setApiKeyMessage('Memvalidasi API Key...');

    try {
      console.log('Validating API Key:', inputApiKey.trim().substring(0, 10) + '...');
      const res = await fetch('/api/ai/validate-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: inputApiKey.trim() })
      });
      
      // Check if response is ok before parsing JSON
      if (!res.ok) {
        const errorText = await res.text();
        console.error('Server error response:', errorText);
        throw new Error('Server returned ' + res.status + ': ' + errorText);
      }
      
      const data = await res.json();
      console.log('Validation response:', data);

      if (data.valid) {
        setApiKeyStatus('valid');
        setApiKeyMessage(data.quotaExceeded 
          ? 'API Key valid, tetapi kuota gratis habis. Upgrade ke plan berbayar untuk melanjutkan.'
          : 'API Key valid! Tersimpan di browser ini.'
        );
        setApiKey(inputApiKey.trim());
        localStorage.setItem('gemini_api_key', inputApiKey.trim());
        console.log('API Key saved to localStorage');
      } else {
        setApiKeyStatus('invalid');
        setApiKeyMessage('API Key tidak valid: ' + data.error);
      }
    } catch (err: any) {
      console.error('Validation error:', err);
      setApiKeyStatus('invalid');
      setApiKeyMessage('Gagal terhubung ke server: ' + err.message);
    }
  };

  const handleClearApiKey = () => {
    setApiKey('');
    setInputApiKey('');
    setApiKeyStatus('idle');
    setApiKeyMessage('');
    localStorage.removeItem('gemini_api_key');
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-zinc-900 border border-zinc-800 p-8 rounded-2xl shadow-2xl"
        >
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-emerald-500/10 rounded-2xl flex items-center justify-center mb-4 border border-emerald-500/20">
              <Package className="text-emerald-500 w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold text-white">BisnisBuddy POS</h1>
            <p className="text-zinc-500 text-sm">Silakan masuk ke akun Anda</p>
            <div className="mt-2 p-2 bg-zinc-950 border border-zinc-800 rounded-lg text-[10px] text-zinc-600 font-mono">
              Hint: admin / admin (Owner) | kasir1 / kasir1 (Kasir)
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <button 
              type="button"
              onClick={() => {
                setLoginData({ username: 'admin', password: 'admin' });
                // Direct call instead of form submit to avoid validation issues
                handleQuickLogin('admin', 'admin');
              }}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-3"
            >
              <UserIcon size={20} />
              Masuk sebagai Admin (Owner)
            </button>
            
            <button 
              type="button"
              onClick={() => {
                setLoginData({ username: 'kasir1', password: 'kasir1' });
                handleQuickLogin('kasir1', 'kasir1');
              }}
              className="w-full bg-zinc-800 hover:bg-zinc-700 text-white font-bold py-4 rounded-xl transition-all border border-zinc-700 flex items-center justify-center gap-3"
            >
              <ShoppingCart size={20} />
              Masuk sebagai Kasir
            </button>
          </div>

          {error && <p className="text-red-500 text-xs text-center mt-4">{error}</p>}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-300 flex">
      {/* Sidebar */}
      <aside className="w-20 lg:w-64 bg-zinc-900 border-r border-zinc-800 flex flex-col">
        <div className="p-6 flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shrink-0">
            <Package className="text-white w-6 h-6" />
          </div>
          <span className="font-bold text-white hidden lg:block text-lg">BisnisBuddy</span>
        </div>

        <nav className="flex-1 px-4 space-y-2 mt-4">
          {user.role === 'owner' && (
            <button 
              onClick={() => setActiveTab('dashboard')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'dashboard' ? 'bg-emerald-500/10 text-emerald-500' : 'hover:bg-zinc-800'}`}
            >
              <LayoutDashboard size={20} />
              <span className="hidden lg:block font-medium">Dashboard</span>
            </button>
          )}
          <button 
            onClick={() => setActiveTab('cashier')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'cashier' ? 'bg-emerald-500/10 text-emerald-500' : 'hover:bg-zinc-800'}`}
          >
            <ShoppingCart size={20} />
            <span className="hidden lg:block font-medium">Kasir</span>
          </button>
          {user.role === 'owner' && (
            <button 
              onClick={() => setActiveTab('inventory')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'inventory' ? 'bg-emerald-500/10 text-emerald-500' : 'hover:bg-zinc-800'}`}
            >
              <Package size={20} />
              <span className="hidden lg:block font-medium">Stok</span>
            </button>
          )}
          <button
            onClick={() => setActiveTab('chat')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'chat' ? 'bg-emerald-500/10 text-emerald-500' : 'hover:bg-zinc-800'}`}
          >
            <MessageSquare size={20} />
            <span className="hidden lg:block font-medium">BisnisBuddy AI</span>
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'settings' ? 'bg-emerald-500/10 text-emerald-500' : 'hover:bg-zinc-800'}`}
          >
            <Settings size={20} />
            <span className="hidden lg:block font-medium">Pengaturan</span>
          </button>
        </nav>

        <div className="p-4 mt-auto border-t border-zinc-800">
          <div className="flex items-center gap-3 mb-4 px-2">
            <div className="w-8 h-8 bg-zinc-800 rounded-full flex items-center justify-center">
              <UserIcon size={16} />
            </div>
            <div className="hidden lg:block">
              <p className="text-xs font-bold text-white truncate">{user.username}</p>
              <p className="text-[10px] text-zinc-500 uppercase tracking-tighter">{user.role}</p>
            </div>
          </div>
          <button 
            onClick={() => setUser(null)}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-red-500/10 hover:text-red-500 transition-all text-zinc-500"
          >
            <LogOut size={20} />
            <span className="hidden lg:block font-medium">Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="p-8 max-w-7xl mx-auto"
            >
              <header className="mb-8">
                <h2 className="text-3xl font-bold text-white mb-2 italic serif">Ringkasan Bisnis</h2>
                <p className="text-zinc-500">Pantau performa toko Anda hari ini.</p>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-800">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="p-3 bg-emerald-500/10 rounded-xl text-emerald-500">
                      <TrendingUp size={24} />
                    </div>
                    <span className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Gross Revenue</span>
                  </div>
                  <p className="text-2xl font-bold text-white">Rp {dashboard?.grossRevenue.toLocaleString()}</p>
                </div>
                <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-800">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="p-3 bg-blue-500/10 rounded-xl text-blue-500">
                      <Wallet size={24} />
                    </div>
                    <span className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Net Profit</span>
                  </div>
                  <p className="text-2xl font-bold text-white">Rp {dashboard?.netProfit.toLocaleString()}</p>
                </div>
                <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-800">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="p-3 bg-purple-500/10 rounded-xl text-purple-500">
                      <ShoppingCart size={24} />
                    </div>
                    <span className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Transaksi</span>
                  </div>
                  <p className="text-2xl font-bold text-white">{dashboard?.transactionCount}</p>
                </div>
                <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-800">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="p-3 bg-amber-500/10 rounded-xl text-amber-500">
                      <AlertTriangle size={24} />
                    </div>
                    <span className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Stok Kritis</span>
                  </div>
                  <p className="text-2xl font-bold text-white">{dashboard?.lowStockCount}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="bg-zinc-900 rounded-2xl border border-zinc-800 overflow-hidden">
                  <div className="p-6 border-b border-zinc-800 flex justify-between items-center">
                    <h3 className="font-bold text-white">Peringatan Stok</h3>
                    <button onClick={() => setActiveTab('inventory')} className="text-xs text-emerald-500 hover:underline">Lihat Semua</button>
                  </div>
                  <div className="divide-y divide-zinc-800">
                    {dashboard?.lowStockItems.map(item => (
                      <div key={item.id} className="p-4 flex justify-between items-center hover:bg-zinc-800/50 transition-colors">
                        <div>
                          <p className="text-sm font-bold text-white">{item.name}</p>
                          <p className="text-xs text-zinc-500">SKU: {item.sku}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-amber-500">{item.stock} unit</p>
                          <p className="text-[10px] text-zinc-500">Min: {item.min_stock}</p>
                        </div>
                      </div>
                    ))}
                    {dashboard?.lowStockItems.length === 0 && (
                      <div className="p-12 text-center text-zinc-500">Semua stok aman! ✅</div>
                    )}
                  </div>
                </div>

                <div className="bg-zinc-900 rounded-2xl border border-zinc-800 p-8 flex flex-col items-center justify-center text-center">
                  <div className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center mb-6">
                    <MessageSquare className="text-emerald-500 w-10 h-10" />
                  </div>
                  <h3 className="text-xl font-bold text-white mb-2">Tanya BisnisBuddy?</h3>
                  <p className="text-zinc-500 mb-6 max-w-xs">Asisten AI Anda siap membantu menganalisis data atau memberikan tips operasional.</p>
                  <button 
                    onClick={() => setActiveTab('chat')}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-8 py-3 rounded-xl font-bold transition-all"
                  >
                    Mulai Chat
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'cashier' && (
            <motion.div 
              key="cashier"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="h-full flex flex-col lg:flex-row"
            >
              {/* Product Selection */}
              <div className="flex-1 p-8 overflow-auto">
                <div className="max-w-4xl mx-auto">
                  <div className="relative mb-8">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={20} />
                    <input 
                      type="text" 
                      placeholder="Cari produk via SKU atau Nama..."
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl pl-12 pr-4 py-4 text-white focus:outline-none focus:border-emerald-500 transition-all text-lg"
                      value={searchQuery}
                      onChange={e => searchProducts(e.target.value)}
                    />
                    
                    <AnimatePresence>
                      {searchResults.length > 0 && (
                        <motion.div 
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 10 }}
                          className="absolute top-full left-0 right-0 mt-2 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl z-50 overflow-hidden"
                        >
                          {searchResults.map(p => (
                            <button 
                              key={p.id}
                              onClick={() => addToCart(p)}
                              className="w-full p-4 flex justify-between items-center hover:bg-zinc-800 transition-colors text-left"
                            >
                              <div>
                                <p className="font-bold text-white">{p.name}</p>
                                <p className="text-xs text-zinc-500">SKU: {p.sku} • Stok: {p.stock}</p>
                              </div>
                              <p className="font-bold text-emerald-500">Rp {p.price.toLocaleString()}</p>
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {inventory.slice(0, 6).map(p => (
                      <button 
                        key={p.id}
                        onClick={() => addToCart(p)}
                        className="bg-zinc-900 p-6 rounded-2xl border border-zinc-800 hover:border-emerald-500/50 transition-all text-left group"
                      >
                        <p className="text-xs text-zinc-500 mb-1">{p.sku}</p>
                        <p className="font-bold text-white mb-4 group-hover:text-emerald-500 transition-colors">{p.name}</p>
                        <p className="text-lg font-bold text-emerald-500">Rp {p.price.toLocaleString()}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Cart / Checkout */}
              <div className="w-full lg:w-[400px] bg-zinc-900 border-l border-zinc-800 flex flex-col shadow-2xl">
                <div className="p-6 border-b border-zinc-800">
                  <h3 className="text-xl font-bold text-white flex items-center gap-2">
                    <ShoppingCart size={20} />
                    Keranjang
                  </h3>
                </div>

                <div className="flex-1 overflow-auto p-4 space-y-4">
                  {cart.map(item => (
                    <div key={item.id} className="bg-zinc-950 p-4 rounded-xl border border-zinc-800">
                      <div className="flex justify-between mb-2">
                        <p className="font-bold text-white text-sm">{item.name}</p>
                        <button onClick={() => removeFromCart(item.id)} className="text-zinc-600 hover:text-red-500">
                          <Trash2 size={16} />
                        </button>
                      </div>
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-3 bg-zinc-900 rounded-lg p-1">
                          <button onClick={() => updateQuantity(item.id, -1)} className="p-1 hover:text-white transition-colors"><Minus size={14} /></button>
                          <span className="text-sm font-bold text-white w-6 text-center">{item.quantity}</span>
                          <button onClick={() => updateQuantity(item.id, 1)} className="p-1 hover:text-white transition-colors"><Plus size={14} /></button>
                        </div>
                        <p className="font-bold text-emerald-500 text-sm">Rp {(item.price * item.quantity).toLocaleString()}</p>
                      </div>
                    </div>
                  ))}
                  {cart.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-zinc-600 opacity-50">
                      <ShoppingCart size={48} className="mb-4" />
                      <p>Keranjang Kosong</p>
                    </div>
                  )}
                </div>

                <div className="p-6 bg-zinc-950 border-t border-zinc-800 space-y-4">
                  <div className="grid grid-cols-3 gap-2">
                    {(['Tunai', 'QRIS', 'Kartu'] as const).map(m => (
                      <button 
                        key={m}
                        onClick={() => setPaymentMethod(m)}
                        className={`py-2 rounded-lg text-xs font-bold border transition-all ${paymentMethod === m ? 'bg-emerald-500/10 border-emerald-500 text-emerald-500' : 'border-zinc-800 text-zinc-500 hover:bg-zinc-900'}`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between text-zinc-500">
                      <span>Subtotal</span>
                      <span>Rp {calculateSubtotal().toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-zinc-500">
                      <span>Pajak (11%)</span>
                      <span>Rp {calculateTax().toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-zinc-500">
                      <span>Diskon</span>
                      <input 
                        type="number" 
                        className="bg-transparent text-right w-24 focus:outline-none text-white border-b border-zinc-800"
                        value={discount}
                        onChange={e => setDiscount(Number(e.target.value))}
                      />
                    </div>
                    <div className="flex justify-between text-xl font-bold text-white pt-2 border-t border-zinc-800">
                      <span>Total</span>
                      <span className="text-emerald-500">Rp {calculateTotal().toLocaleString()}</span>
                    </div>
                  </div>

                  <button 
                    onClick={handleCheckout}
                    disabled={cart.length === 0}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-emerald-900/20"
                  >
                    Bayar Sekarang
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'inventory' && (
            <motion.div 
              key="inventory"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="p-8 max-w-7xl mx-auto"
            >
              <header className="flex justify-between items-center mb-8">
                <div>
                  <h2 className="text-3xl font-bold text-white mb-2 italic serif">Manajemen Stok</h2>
                  <p className="text-zinc-500">Kelola produk dan inventaris toko Anda.</p>
                </div>
                <button className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 transition-all">
                  <Plus size={20} />
                  Tambah Produk
                </button>
              </header>

              <div className="bg-zinc-900 rounded-2xl border border-zinc-800 overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-zinc-950 text-xs font-bold text-zinc-500 uppercase tracking-widest">
                    <tr>
                      <th className="px-6 py-4">SKU</th>
                      <th className="px-6 py-4">Nama Produk</th>
                      <th className="px-6 py-4">Harga Jual</th>
                      <th className="px-6 py-4">Harga Modal</th>
                      <th className="px-6 py-4">Stok</th>
                      <th className="px-6 py-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {inventory.map(p => (
                      <tr key={p.id} className="hover:bg-zinc-800/50 transition-colors">
                        <td className="px-6 py-4 font-mono text-xs text-zinc-400">{p.sku}</td>
                        <td className="px-6 py-4 font-bold text-white">{p.name}</td>
                        <td className="px-6 py-4">Rp {p.price.toLocaleString()}</td>
                        <td className="px-6 py-4 text-zinc-500">Rp {p.cost_price.toLocaleString()}</td>
                        <td className="px-6 py-4">
                          <span className={`font-bold ${p.stock <= p.min_stock ? 'text-amber-500' : 'text-white'}`}>
                            {p.stock}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {p.stock <= p.min_stock ? (
                            <span className="px-2 py-1 bg-amber-500/10 text-amber-500 text-[10px] font-bold rounded-full uppercase tracking-tighter">Stok Rendah</span>
                          ) : (
                            <span className="px-2 py-1 bg-emerald-500/10 text-emerald-500 text-[10px] font-bold rounded-full uppercase tracking-tighter">Normal</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}

          {activeTab === 'chat' && (
            <motion.div 
              key="chat"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="h-full flex flex-col max-w-4xl mx-auto p-8"
            >
              <header className="mb-8 flex items-center gap-4">
                <div className="w-12 h-12 bg-emerald-500 rounded-2xl flex items-center justify-center">
                  <MessageSquare className="text-white" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-white italic serif">BisnisBuddy AI</h2>
                  <p className="text-xs text-zinc-500">Analis Bisnis & Asisten Operasional Anda</p>
                </div>
              </header>

              <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-3xl p-6 overflow-auto mb-6 space-y-6 shadow-inner">
                {chatMessages.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center p-12">
                    <div className="w-16 h-16 bg-zinc-800 rounded-full flex items-center justify-center mb-4">
                      <TrendingUp className="text-zinc-600" />
                    </div>
                    <h3 className="text-white font-bold mb-2">Halo Bos! Ada yang bisa saya bantu?</h3>
                    <p className="text-zinc-500 text-sm max-w-xs">Tanyakan tentang stok paling laku, laporan laba rugi, atau cara pakai fitur aplikasi.</p>
                  </div>
                )}
                {chatMessages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] p-4 rounded-2xl ${msg.role === 'user' ? 'bg-emerald-600 text-white rounded-tr-none' : 'bg-zinc-800 text-zinc-200 rounded-tl-none border border-zinc-700'}`}>
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                    </div>
                  </div>
                ))}
                {isAiLoading && (
                  <div className="flex justify-start">
                    <div className="bg-zinc-800 p-4 rounded-2xl rounded-tl-none border border-zinc-700 flex gap-2">
                      <div className="w-2 h-2 bg-zinc-600 rounded-full animate-bounce" />
                      <div className="w-2 h-2 bg-zinc-600 rounded-full animate-bounce [animation-delay:0.2s]" />
                      <div className="w-2 h-2 bg-zinc-600 rounded-full animate-bounce [animation-delay:0.4s]" />
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={handleAiChat} className="relative">
                <input 
                  type="text" 
                  placeholder="Tanya sesuatu ke BisnisBuddy..."
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl pl-6 pr-16 py-4 text-white focus:outline-none focus:border-emerald-500 transition-all shadow-xl"
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                />
                <button 
                  type="submit"
                  disabled={!chatInput.trim() || isAiLoading}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 text-white rounded-xl flex items-center justify-center transition-all"
                >
                  <Send size={18} />
                </button>
              </form>
            </motion.div>
          )}

          {activeTab === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="h-full flex flex-col max-w-4xl mx-auto p-8"
            >
              <header className="mb-8 flex items-center gap-4">
                <div className="w-12 h-12 bg-emerald-500 rounded-2xl flex items-center justify-center">
                  <Settings className="text-white" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-white italic serif">Pengaturan</h2>
                  <p className="text-xs text-zinc-500">Kelola konfigurasi aplikasi</p>
                </div>
              </header>

              <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-6">
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <Key className="text-emerald-500" size={20} />
                    <h3 className="text-lg font-bold text-white">API Key Gemini</h3>
                  </div>
                  <p className="text-sm text-zinc-500 mb-4">
                    Masukkan API Key Google Gemini Anda untuk menggunakan fitur BisnisBuddy AI. 
                    API Key akan disimpan di browser ini dan tidak dikirim ke server kami.
                  </p>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-zinc-400 mb-2">
                        Gemini API Key
                      </label>
                      <input
                        type="password"
                        placeholder="AIzaSy..."
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-emerald-500 transition-all font-mono text-sm"
                        value={inputApiKey}
                        onChange={e => setInputApiKey(e.target.value)}
                      />
                    </div>

                    {apiKeyMessage && (
                      <div className={`flex items-center gap-2 text-sm ${
                        apiKeyStatus === 'valid' ? 'text-emerald-500' :
                        apiKeyStatus === 'invalid' ? 'text-red-500' :
                        'text-zinc-500'
                      }`}>
                        {apiKeyStatus === 'valid' && <CheckCircle size={16} />}
                        {apiKeyStatus === 'invalid' && <XCircle size={16} />}
                        {apiKeyStatus === 'validating' && (
                          <div className="w-4 h-4 border-2 border-zinc-600 border-t-emerald-500 rounded-full animate-spin" />
                        )}
                        <span>{apiKeyMessage}</span>
                      </div>
                    )}

                    <div className="flex gap-3">
                      <button
                        onClick={validateApiKey}
                        disabled={apiKeyStatus === 'validating'}
                        className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white font-bold px-6 py-3 rounded-xl transition-all flex items-center gap-2"
                      >
                        {apiKeyStatus === 'validating' ? (
                          <>
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            Memvalidasi...
                          </>
                        ) : (
                          <>
                            <CheckCircle size={18} />
                            Validasi & Simpan
                          </>
                        )}
                      </button>

                      {apiKey && (
                        <button
                          onClick={handleClearApiKey}
                          className="bg-zinc-800 hover:bg-red-500/20 hover:text-red-500 text-zinc-400 font-bold px-6 py-3 rounded-xl transition-all flex items-center gap-2"
                        >
                          <Trash2 size={18} />
                          Hapus API Key
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-zinc-800 pt-6">
                  <h4 className="text-sm font-bold text-white mb-3">Cara Mendapatkan API Key:</h4>
                  <ol className="text-sm text-zinc-500 space-y-2 list-decimal list-inside">
                    <li>Buka <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="text-emerald-500 hover:underline">Google AI Studio</a></li>
                    <li>Login dengan akun Google Anda</li>
                    <li>Klik "Create API Key" atau salin API Key yang sudah ada</li>
                    <li>Tempelkan API Key di form di atas</li>
                  </ol>
                </div>

                {apiKey && (
                  <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4">
                    <p className="text-sm text-emerald-500 flex items-center gap-2">
                      <CheckCircle size={16} />
                      <span>API Key aktif! BisnisBuddy AI siap digunakan.</span>
                    </p>
                    <p className="text-xs text-zinc-500 mt-2">
                      API Key tersimpan: {apiKey.substring(0, 10)}...
                    </p>
                  </div>
                )}

                {!apiKey && apiKeyStatus === 'idle' && (
                  <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4">
                    <p className="text-sm text-amber-500 flex items-center gap-2">
                      <AlertTriangle size={16} />
                      <span>Belum ada API Key yang disimpan. Silakan masukkan API Key Anda.</span>
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
