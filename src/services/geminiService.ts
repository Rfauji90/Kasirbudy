import { GoogleGenAI } from "@google/genai";

export const getBisnisBuddyResponse = async (userPrompt: string, businessContext: any, apiKey?: string) => {
  const key = apiKey || process.env.GEMINI_API_KEY || "";
  const ai = new GoogleGenAI({ apiKey: key });
  const model = "gemini-1.5-flash";
  
  const systemInstruction = `
Anda adalah 'BisnisBuddy', chatbot AI yang terintegrasi dengan database aplikasi POS. Peran Anda adalah sebagai analis bisnis dan asisten operasional.

KONTEKS BISNIS SAAT INI:
${JSON.stringify(businessContext, null, 2)}

INSTRUKSI KERJA:
1. Data Retrieval: Gunakan konteks di atas untuk menjawab pertanyaan user. Jika data tidak ada, katakan dengan jujur.
2. Analisis Tren: Berikan wawasan (insight) berdasarkan angka. Jika penjualan turun, sarankan promo.
3. Panduan Teknis: Jika user bingung cara pakai fitur, berikan tutorial singkat.
   - Tambah Produk: Menu Manajemen Stok -> Tombol Tambah.
   - Transaksi: Menu Kasir -> Scan/Cari -> Pilih Pembayaran.
4. Gaya Komunikasi: Profesional, cerdas, tapi tetap santai (seperti rekan kerja). Gunakan emoji sesekali.
5. Bahasa: Bahasa Indonesia.

Contoh Respon:
'Halo Bos! Penjualan kopi hari ini naik 20% dibanding kemarin. Tapi hati-hati, stok biji kopi Arabica tinggal 2kg lagi. Mau saya buatkan daftar belanja ke supplier?'
`;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: userPrompt,
      config: {
        systemInstruction,
      },
    });
    return response.text;
  } catch (error) {
    console.error("AI Error:", error);
    return "Maaf Bos, BisnisBuddy sedang sedikit pusing. Coba tanya lagi nanti ya! 😅";
  }
};
