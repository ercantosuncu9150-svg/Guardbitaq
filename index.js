const express = require('express');
const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ============= VERI DEPOLAMA =============
const DATA_FILE = path.join(__dirname, 'data.json');

let data = {
  botToken: '',
  chatId: '',
  deleteMedia: true,
  deletePhone: true,
  deleteTC: true,
  autoReply: {}
};

let bot = null;
let isBotRunning = false;

function loadData() {
  if (fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE);
      const loaded = JSON.parse(raw);
      data = { ...data, ...loaded };
      return true;
    } catch (e) {
      console.log('Veri dosyasi okunamadi');
      return false;
    }
  }
  return false;
}

function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

loadData();

// ============= BOT BASLAT =============
function startBot() {
  if (!data.botToken || !data.chatId) {
    console.log('Bot token veya chat ID eksik');
    return false;
  }

  try {
    if (bot) {
      try { bot.stopPolling(); } catch(e) {}
      bot = null;
    }

    bot = new TelegramBot(data.botToken, { polling: true });
    isBotRunning = true;

    bot.onText(/\/start/, (msg) => {
      const chatId = msg.chat.id.toString();
      if (chatId !== data.chatId) {
        bot.sendMessage(chatId, 'Bu bot sadece yetkili gruplarda calisir.');
        return;
      }
      bot.sendMessage(chatId, 'Guard bot aktif');
    });

    bot.on('message', async (msg) => {
      const chatId = msg.chat.id.toString();
      if (chatId !== data.chatId) return;

      const messageId = msg.message_id;
      let deleted = false;

      // ===== MEDYA SILME (FOTO, VIDEO, GIF, DOKUMAN, SES) =====
      if (data.deleteMedia) {
        const hasMedia = msg.photo || 
                        msg.video || 
                        msg.animation || 
                        msg.document || 
                        msg.audio || 
                        msg.voice || 
                        msg.video_note ||
                        msg.sticker;
        
        if (hasMedia) {
          try { 
            await bot.deleteMessage(chatId, messageId);
            deleted = true;
            console.log('Medya silindi: ' + messageId);
          } catch(e) {
            console.log('Medya silinemedi:', e.message);
          }
        }
      }

      // ===== TELEFON / TC SILME =====
      if (msg.text && (data.deletePhone || data.deleteTC) && !deleted) {
        const text = msg.text;
        let hasPhone = false;
        let hasTC = false;

        if (data.deletePhone) {
          const phoneRegex = /(\+?90|0)?[-\s]?5\d{2}[-\s]?\d{3}[-\s]?\d{2}[-\s]?\d{2}/g;
          hasPhone = phoneRegex.test(text);
        }

        if (data.deleteTC) {
          const tcRegex = /\b[1-9][0-9]{10}\b/g;
          hasTC = tcRegex.test(text);
        }

        if (hasPhone || hasTC) {
          try { 
            await bot.deleteMessage(chatId, messageId);
            deleted = true;
            console.log('Telefon/TC iceren mesaj silindi: ' + messageId);
          } catch(e) {
            console.log('Mesaj silinemedi:', e.message);
          }
        }
      }

      // ===== OTOMATIK CEVAP =====
      if (msg.text && !deleted) {
        const text = msg.text;
        for (const [key, value] of Object.entries(data.autoReply)) {
          if (text.toLowerCase().includes(key.toLowerCase())) {
            bot.sendMessage(chatId, value);
            break;
          }
        }
      }
    });

    bot.on('error', (error) => {
      console.error('Bot error:', error.message);
    });

    bot.on('polling_error', (error) => {
      console.error('Polling error:', error.message);
    });

    console.log('Bot baslatildi');
    return true;
  } catch (e) {
    console.error('Bot baslatilamadi:', e.message);
    isBotRunning = false;
    return false;
  }
}

// ============= RENDER URL =============
function getRenderUrl() {
  return process.env.RENDER_EXTERNAL_URL || process.env.RENDER_URL || null;
}

// ============= WEB ARAYUZ =============
app.get('/', (req, res) => {
  const renderUrl = getRenderUrl() || 'Render URL bulunamadi';
  const isRunning = isBotRunning && bot !== null;

  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
        <title>Guard Bot Kontrol Paneli</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body { font-family: Arial, sans-serif; background: #0f0f1a; color: #eee; padding: 20px; }
            .container { max-width: 800px; margin: 0 auto; background: #1a1a2e; padding: 25px; border-radius: 15px; }
            h1 { text-align: center; margin-bottom: 25px; color: #e94560; }
            h2 { margin: 20px 0 12px 0; color: #0f3460; font-size: 18px; }
            .input-group { margin: 10px 0; }
            .input-group label { display: block; margin-bottom: 5px; font-weight: bold; }
            .input-group input { width: 100%; padding: 12px; border-radius: 8px; border: 1px solid #333; background: #0f0f1a; color: #eee; font-size: 14px; }
            .setting { background: #0f3460; padding: 12px 15px; border-radius: 10px; margin: 8px 0; display: flex; justify-content: space-between; align-items: center; }
            .setting label { cursor: pointer; }
            input[type="checkbox"] { width: 20px; height: 20px; cursor: pointer; accent-color: #e94560; }
            .btn { background: #e94560; color: white; border: none; padding: 12px 25px; border-radius: 8px; cursor: pointer; font-size: 16px; transition: 0.3s; width: 100%; margin-top: 5px; }
            .btn:hover { background: #c73652; }
            .btn-green { background: #00b894; }
            .btn-green:hover { background: #00a381; }
            .status { margin: 15px 0; padding: 15px; background: #0f0f1a; border-radius: 8px; border-left: 4px solid #e94560; }
            .status .online { color: #00b894; }
            .status .offline { color: #e94560; }
            .reply-item { background: #0f3460; padding: 10px; border-radius: 8px; margin: 5px 0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 5px; }
            .reply-item button { background: #e94560; color: white; border: none; padding: 5px 15px; border-radius: 5px; cursor: pointer; }
            .reply-item button:hover { background: #c73652; }
            .inline-group { display: flex; gap: 10px; flex-wrap: wrap; }
            .inline-group input { flex: 1; min-width: 150px; padding: 10px; border-radius: 8px; border: 1px solid #333; background: #0f0f1a; color: #eee; }
            .inline-group .btn { width: auto; padding: 10px 20px; }
            .footer { text-align: center; margin-top: 25px; color: #666; font-size: 13px; }
            .warning { color: #fdcb6e; font-size: 14px; margin: 5px 0; }
            @media (max-width: 600px) { .container { padding: 15px; } .setting { flex-direction: column; gap: 8px; } }
        </style>
    </head>
    <body>
        <div class="container">
            <h1>Guard Bot Kontrol Paneli</h1>

            <div class="status">
                <strong>Bot Durumu:</strong> 
                <span class="${isRunning ? 'online' : 'offline'}">${isRunning ? 'Aktif' : 'Pasif'}</span>
                <br><strong>Render URL:</strong> <span id="renderUrl">${renderUrl}</span>
            </div>

            <h2>Bot Girisi</h2>
            <div class="input-group">
                <label>Bot Token</label>
                <input type="text" id="botToken" placeholder="1234567890:ABCdefGHIjklMNOpqrsTUVwxyz" value="${data.botToken || ''}">
            </div>
            <div class="input-group">
                <label>Chat ID</label>
                <input type="text" id="chatId" placeholder="-1001234567890" value="${data.chatId || ''}">
            </div>
            <button class="btn btn-green" onclick="saveBot()">Botu Kaydet ve Baslat</button>

            <h2>Ayarlar</h2>
            <div class="setting">
                <label>Medya Silme (Foto/Video/Gif/Sticker)</label>
                <input type="checkbox" id="deleteMedia" ${data.deleteMedia ? 'checked' : ''}>
            </div>
            <div class="setting">
                <label>Telefon Numarasi Silme</label>
                <input type="checkbox" id="deletePhone" ${data.deletePhone ? 'checked' : ''}>
            </div>
            <div class="setting">
                <label>TC Kimlik Numarasi Silme</label>
                <input type="checkbox" id="deleteTC" ${data.deleteTC ? 'checked' : ''}>
            </div>
            <button class="btn" onclick="saveSettings()">Ayarlari Kaydet</button>

            <h2>Otomatik Cevaplar</h2>
            <div class="inline-group">
                <input type="text" id="replyKey" placeholder="Kelime">
                <input type="text" id="replyValue" placeholder="Cevap">
                <button class="btn" onclick="addReply()" style="width:auto;padding:10px 20px;">Ekle</button>
            </div>
            <div id="replyList">
                ${Object.entries(data.autoReply).map(([key, value]) => `
                    <div class="reply-item">
                        <span><strong>${key}</strong> → ${value}</span>
                        <button onclick="deleteReply('${key}')">Sil</button>
                    </div>
                `).join('')}
            </div>

            <div class="footer">Guard Bot | Kalici Oturum | Render Keep Alive</div>
        </div>

        <script>
            async function saveBot() {
                const token = document.getElementById('botToken').value.trim();
                const chatId = document.getElementById('chatId').value.trim();

                if (!token || !chatId) {
                    alert('Bot token ve chat ID giriniz');
                    return;
                }

                const res = await fetch('/bot', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ botToken: token, chatId: chatId })
                });

                const data = await res.json();
                if (data.success) {
                    alert('Bot baslatildi');
                    location.reload();
                } else {
                    alert('Hata: ' + data.error);
                }
            }

            async function saveSettings() {
                const data = {
                    deleteMedia: document.getElementById('deleteMedia').checked,
                    deletePhone: document.getElementById('deletePhone').checked,
                    deleteTC: document.getElementById('deleteTC').checked
                };
                
                const res = await fetch('/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
                
                if (res.ok) {
                    alert('Ayarlar kaydedildi');
                    location.reload();
                } else {
                    alert('Hata olustu');
                }
            }

            async function addReply() {
                const key = document.getElementById('replyKey').value.trim();
                const value = document.getElementById('replyValue').value.trim();
                
                if (!key || !value) {
                    alert('Kelime ve cevap girin');
                    return;
                }
                
                const res = await fetch('/reply', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key, value })
                });
                
                if (res.ok) {
                    location.reload();
                } else {
                    alert('Hata olustu');
                }
            }

            async function deleteReply(key) {
                if (!confirm('Bu cevabi silmek istediginize emin misiniz?')) return;
                
                const res = await fetch('/reply', {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key })
                });
                
                if (res.ok) {
                    location.reload();
                } else {
                    alert('Hata olustu');
                }
            }

            fetch('/render-url')
                .then(res => res.json())
                .then(data => {
                    if (data.url) {
                        document.getElementById('renderUrl').textContent = data.url;
                    }
                })
                .catch(() => {});
        </script>
    </body>
    </html>
  `);
});

// ============= API ENDPOINTLERI =============

app.post('/bot', (req, res) => {
  const { botToken, chatId } = req.body;

  if (!botToken || !chatId) {
    return res.status(400).json({ error: 'Bot token ve chat ID gerekli' });
  }

  data.botToken = botToken;
  data.chatId = chatId;
  saveData();

  const started = startBot();
  if (started) {
    res.json({ success: true, message: 'Bot baslatildi' });
  } else {
    res.json({ success: false, error: 'Bot baslatilamadi, token gecersiz olabilir' });
  }
});

app.post('/settings', (req, res) => {
  const { deleteMedia, deletePhone, deleteTC } = req.body;
  data.deleteMedia = deleteMedia !== undefined ? deleteMedia : data.deleteMedia;
  data.deletePhone = deletePhone !== undefined ? deletePhone : data.deletePhone;
  data.deleteTC = deleteTC !== undefined ? deleteTC : data.deleteTC;
  saveData();
  res.json({ success: true });
});

app.post('/reply', (req, res) => {
  const { key, value } = req.body;
  if (!key || !value) {
    return res.status(400).json({ error: 'Eksik parametre' });
  }
  data.autoReply[key] = value;
  saveData();
  res.json({ success: true });
});

app.delete('/reply', (req, res) => {
  const { key } = req.body;
  if (!key) {
    return res.status(400).json({ error: 'Eksik parametre' });
  }
  delete data.autoReply[key];
  saveData();
  res.json({ success: true });
});

app.get('/settings', (req, res) => {
  res.json({
    deleteMedia: data.deleteMedia,
    deletePhone: data.deletePhone,
    deleteTC: data.deleteTC,
    autoReply: data.autoReply,
    isRunning: isBotRunning && bot !== null
  });
});

app.get('/render-url', (req, res) => {
  res.json({ url: getRenderUrl() });
});

// ============= KEEP ALIVE =============
async function pingSelf() {
  try {
    const url = getRenderUrl();
    if (!url) return;
    await axios.get(url, { timeout: 5000 });
    console.log('Keep Alive ping basarili');
  } catch (e) {
    // Sessiz
  }
}

setInterval(pingSelf, 3 * 60 * 1000);
setTimeout(pingSelf, 5000);

// ============= BASLAT =============
app.listen(PORT, '0.0.0.0', () => {
  console.log('========================================');
  console.log('Guard Bot Panel');
  console.log('Port:', PORT);
  console.log('Render URL:', getRenderUrl() || 'Bekleniyor...');

  if (data.botToken && data.chatId) {
    const started = startBot();
    console.log('Bot durumu:', started ? 'Aktif' : 'Pasif (token gecersiz olabilir)');
  } else {
    console.log('Bot token ve chat ID girilmedi, arayuzden giriniz');
  }
  console.log('========================================');
});

// ============= HATA YAKALAMA =============
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err.message);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err.message);
});