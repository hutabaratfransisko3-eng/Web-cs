const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(__dirname));

// Arahkan halaman utama langsung ke index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Auto-fix kapitalisasi entitas resmi (misal: "kota Chicago" -> "Kota Chicago")
function rapikanKapitalisasi(teks) {
  return teks
    .replace(/\b(kota)\s+([A-Z])/g, 'Kota $2')
    .replace(/\b(universitas)\s+([A-Z])/g, 'Universitas $2')
    .replace(/\b(jalan)\s+([A-Z])/g, 'Jalan $2')
    .replace(/\b(provinsi)\s+([A-Z])/g, 'Provinsi $2')
    .replace(/\b(rumah sakit)\s+([A-Z])/g, 'Rumah Sakit $2')
    .replace(/\b(ayah|ibu)\s+nya\b/gi, '$1nya');
}

// Pastikan setiap paragraf diawali tepat 3 spasi, tanpa spasi ganda di dalam kalimat, dan dipisah baris kosong
function formatTigaSpasi(teks) {
  return teks
    .trim()
    .split(/\n\s*\n/)
    .map((p) => rapikanKapitalisasi(p.replace(/[ \t]+/g, ' ').trim()))
    .filter((p) => p.length > 0)
    .slice(0, 4) // Batasi maksimal 4 paragraf
    .map((p) => `   ${p}`)
    .join('\n\n');
}

// Generate Character Story menggunakan API Groq
async function generateWithGroq(nama, tglLahir, mode, tema) {
  const groqApiKey = process.env.GROQ_API_KEY;
  if (!groqApiKey) {
    throw new Error('GROQ_API_KEY belum diatur di Environment Variables Railway.');
  }

  const instruksiTema =
    mode === 'custom' && tema
      ? `Alur cerita CUSTOM (WAJIB diikuti): ${tema}. Jadikan permintaan alur custom ini sebagai prioritas utama cerita, dengan tetap menyesuaikan nama karakter "${nama}".`
      : `Identifikasi secara otomatis asal negara, etnis, atau kultur dari nama "${nama}" (misalnya nama Spanyol/Latin dari Meksiko/Spanyol, Italia dari Italia, Jepang dari Jepang, Inggris/Amerika dari Amerika Serikat atau Inggris, dan sebagainya). Tentukan sendiri kota kelahiran, lingkungan keluarga, profesi, serta alur cerita yang realistis dan sesuai dengan latar budaya asli nama tersebut. Jangan gunakan unsur, budaya, tempat, atau istilah lokal Indonesia sama sekali (seperti SD/SMP/SMA, rupiah, desa, balai desa, RT/RW, dsb.).`;

  const prompt = `Buat sebuah character story dalam bahasa Indonesia tentang seseorang bernama "${nama}" yang lahir pada tanggal "${tglLahir}".

${instruksiTema}

Aturan GAYA BAHASA & ANTI-AI (WAJIB):
1. Tulis dengan gaya bahasa bercerita yang natural, luwes, mengalir, dan terasa seperti ditulis oleh manusia asli — JANGAN terdengar kaku, datar, atau seperti hasil AI.
2. Buat kalimat yang saling menyatu dan utuh. DILARANG membuat deretan kalimat pendek yang terpotong-potong.
3. Jaga alur waktu dan perkembangan karakter agar realistis, bertahap, dan tidak melompat-lompat terlalu cepat.

Aturan EYD, KBBI & KAPITALISASI (WAJIB):
1. Gunakan kata baku sesuai KBBI. Contoh yang WAJIB benar: "mengorganisasi" (bukan "mengorganisir"), "andal" (bukan "handal"), "sedikit pun" (bukan "sedikitpun"), "analisis" (bukan "analisa"), "praktik" (bukan "praktek"), "risiko" (bukan "resiko"), "aktivitas" (bukan "aktifitas").
2. Penulisan imbuhan "di-" yang benar (digabung untuk kata kerja pasif seperti "dibesarkan", "dipukul", "dikenal"; dipisah untuk kata depan tempat seperti "di rumah", "di kota").
3. Penulisan "-nya" selalu digabung (contoh: "ayahnya", "ibunya", bukan "ayah nya" atau "ibu nya").
4. Gunakan huruf kapital untuk nama diri dan entitas resmi beserta jenisnya: contoh WAJIB "Kota Chicago", "Kota San Fierro", "Universitas Harvard", "Jalan Sudirman". JANGAN tulis "kota Chicago" atau "universitas Harvard".
5. Kata umum seperti "ayahnya", "ibunya", "kota" (tanpa nama kota), "negara" (tanpa nama negara), "sekolah", dan profesi di tengah kalimat (contoh: "seorang guru bahasa Inggris") WAJIB huruf kecil untuk kata umumnya, dan kapital untuk nama bahasa/bangsa.
6. Tidak boleh ada typo, singkatan (seperti "yg"), atau spasi ganda di dalam kalimat.

Aturan FORMAT (WAJIB):
1. Terdiri dari tepat 4 paragraf.
2. Setiap paragraf WAJIB memiliki minimal 4 kalimat yang lengkap, padat, dan saling terhubung.
3. Minimal 5 kata terlebih dahulu di awal setiap paragraf sebelum tanda koma pertama.
4. Tanggal lahir WAJIB ditulis dengan angka persis seperti input ("${tglLahir}"), JANGAN dieja menjadi huruf.
5. Jangan gunakan judul, poin, nomor, tanda kutip pembuka/penutup, atau kalimat pengantar. Langsung tulis 4 paragraf ceritanya saja.
6. Pisahkan antar paragraf dengan satu baris kosong.`;

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${groqApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      messages: [
        {
          role: 'system',
          content: 'Kamu adalah penulis character story profesional berbahasa Indonesia yang menulis dengan gaya bahasa natural layaknya manusia (tidak kaku seperti AI), sangat teliti terhadap KBBI/EYD, kapitalisasi yang tepat, serta selalu mematuhi aturan format.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.78,
      max_tokens: 4096
    })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data?.error?.message || 'Gagal memanggil API Groq.');
  }

  const rawStory = data?.choices?.[0]?.message?.content;
  if (!rawStory) {
    throw new Error('Respons dari Groq kosong.');
  }

  return formatTigaSpasi(rawStory);
}

app.post('/api/generate', async (req, res) => {
  const { nama, tglLahir, mode, tema } = req.body;
  const pastebinKey = process.env.PASTEBIN_API_KEY;

  if (!nama || !tglLahir) {
    return res.status(400).json({ error: 'Nama karakter dan tanggal lahir wajib diisi.' });
  }

  let storyText = '';
  try {
    storyText = await generateWithGroq(
      nama.trim(),
      tglLahir.trim(),
      mode || 'random',
      (tema || '').trim()
    );
  } catch (err) {
    return res.status(500).json({ error: `Error Groq: ${err.message}` });
  }

  // Jika API Key Pastebin belum dipasang, tetap kirim hasil ceritanya
  if (!pastebinKey) {
    return res.status(200).json({
      story: storyText,
      pastebinUrl: null,
      warning: 'Cerita berhasil dibuat, tapi PASTEBIN_API_KEY belum diatur di Railway.'
    });
  }

  try {
    const params = new URLSearchParams();
    params.append('api_dev_key', pastebinKey);
    params.append('api_option', 'paste');
    params.append('api_paste_code', storyText);
    params.append('api_paste_name', `Character Story - ${nama.trim()}`);
    params.append('api_paste_private', '0'); // 0 = Public, 1 = Unlisted
    params.append('api_paste_expire_date', 'N'); // Tidak pernah kedaluwarsa

    const response = await fetch('https://pastebin.com/api/api_post.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString()
    });

    const resultText = await response.text();

    if (!response.ok || !resultText.startsWith('http')) {
      return res.status(502).json({
        story: storyText,
        error: `Gagal upload ke Pastebin: ${resultText}`
      });
    }

    return res.json({
      story: storyText,
      pastebinUrl: resultText.trim()
    });
  } catch (err) {
    return res.status(500).json({
      story: storyText,
      error: `Terjadi kesalahan saat upload ke Pastebin: ${err.message}`
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server berjalan di port ${PORT}`);
});
