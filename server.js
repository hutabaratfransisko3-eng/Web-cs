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

// Pastikan setiap paragraf diawali tepat 3 spasi dan dipisah baris kosong
function formatTigaSpasi(teks) {
  return teks
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.trim())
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

Aturan PENULISAN & FORMAT (WAJIB):
1. Terdiri dari tepat 4 paragraf.
2. Setiap paragraf WAJIB memiliki minimal 4 kalimat yang lengkap, padat, dan saling terhubung (tidak boleh kurang dari 4 kalimat per paragraf).
3. Tidak ada salah penulisan kata (typo), gunakan bahasa Indonesia yang baku, rapi, dan mengalir natural.
4. Minimal 5 kata terlebih dahulu di awal setiap paragraf sebelum tanda koma pertama.
5. Tanggal lahir WAJIB ditulis dengan angka persis seperti input ("${tglLahir}"), JANGAN dieja menjadi huruf atau kalimat (contoh yang BENAR: "1 Januari 2000", contoh yang SALAH: "satu Januari dua ribu").
6. Jangan gunakan judul, poin, nomor, tanda kutip pembuka/penutup, atau kalimat pengantar seperti "Berikut adalah...". Langsung tulis 4 paragraf ceritanya saja.
7. Pisahkan antar paragraf dengan satu baris kosong.
8. Gunakan huruf kapital yang benar sesuai EYD/PUEBI untuk semua nama diri dan entitas resmi (nama kota, negara, jalan, sekolah, universitas, rumah sakit, perusahaan, dan organisasi). Contoh yang BENAR: "Kota San Fierro", "Universitas Harvard", "Jalan Sudirman". Contoh yang SALAH: "kota San Fierro", "universitas Harvard", "jalan Sudirman".
`;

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
          content: 'Kamu adalah penulis character story profesional dalam bahasa Indonesia baku yang sangat disiplin mengikuti aturan format, selalu menulis minimal 4 kalimat per paragraf, selalu menulis tanggal lahir dengan angka (bukan dieja huruf), dan mampu menyesuaikan latar budaya cerita secara akurat berdasarkan nama karakter.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.75,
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
