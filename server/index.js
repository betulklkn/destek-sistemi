require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const app = express();
const server = require('http').createServer(app);
const { Server } = require('socket.io');
const io = new Server(server, { cors: { origin: 'http://localhost:5173' } });
app.use(cors());
app.use(express.json());

const metin = (v) => typeof v === 'string' && v.trim().length > 0;

// Kayıt
app.post('/api/register', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!metin(name) || !metin(email) || !metin(password) || password.length < 8) {
    return res.status(400).json({ error: 'Ad, e-posta ve en az 8 karakterli şifre gerekli' });
  }
  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, role',
      [name.trim(), email.trim().toLowerCase(), hash]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Bu e-posta kayıtlı' });
    throw err;
  }
});

// Giriş
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!metin(email) || !metin(password)) {
    return res.status(400).json({ error: 'E-posta ve şifre gerekli' });
  }
  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email.trim().toLowerCase()]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'E-posta veya şifre hatalı' });
  }
  const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });
  res.json({ token });
});

// Giriş kontrolü
function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Giriş gerekli' });
  }
}
function oneri(yazi) {
  const harf = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
  const s = yazi.toLocaleLowerCase('tr').replace(/[çğıöşü]/g, (c) => harf[c]);
  let kategori = 'Diğer';
  if (/yazici|ekran|klavye|fare|bilgisayar/.test(s)) kategori = 'Donanım';
  else if (/internet|wifi|vpn|baglanti/.test(s)) kategori = 'Ağ';
  else if (/sifre|parola|hesap|giris/.test(s)) kategori = 'Hesap';
  const oncelik = /acil|calismiyor|acilmiyor|giremiyorum/.test(s) ? 'high' : 'medium';
  return { kategori, oncelik };
}

// Talep açma
app.post('/api/tickets', auth, async (req, res) => {
  const { title, description } = req.body || {};
  if (!metin(title) || !metin(description)) {
    return res.status(400).json({ error: 'Başlık ve açıklama gerekli' });
  }
    const { kategori, oncelik } = oneri(`${title} ${description}`);
  const { rows } = await pool.query(
    'INSERT INTO tickets (title, description, created_by, category, priority) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [title.trim(), description.trim(), req.user.id, kategori, oncelik]
  );
  res.status(201).json(rows[0]);
});

// Talep listesi
app.get('/api/tickets', auth, async (req, res) => {
  const musteri = req.user.role === 'customer';
  const { rows } = await pool.query(
    `SELECT * FROM tickets ${musteri ? 'WHERE created_by = $1' : ''} ORDER BY created_at DESC`,
    musteri ? [req.user.id] : []
  );
  res.json(rows);
});

// Durum güncelleme (yalnızca personel)
app.patch('/api/tickets/:id', auth, async (req, res) => {
  if (req.user.role === 'customer') return res.status(403).json({ error: 'Yetkin yok' });
  const id = Number(req.params.id);
  const { status } = req.body || {};
  if (!Number.isInteger(id) || !['open', 'in_progress', 'resolved'].includes(status)) {
    return res.status(400).json({ error: 'Geçersiz istek' });
  }
  const { rows } = await pool.query(
    `UPDATE tickets SET status = $1::text, assigned_to = $2,
       resolved_at = CASE WHEN $1::text = 'resolved' THEN now() END
     WHERE id = $3 RETURNING *`,
    [status, req.user.id, id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Talep bulunamadı' });
  res.json(rows[0]);
});

// Müşteri yalnızca kendi talebine erişebilir
async function talepErisimi(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Geçersiz istek' });
  const { rows } = await pool.query('SELECT created_by FROM tickets WHERE id = $1', [id]);
  if (!rows[0] || (req.user.role === 'customer' && rows[0].created_by !== req.user.id)) {
    return res.status(404).json({ error: 'Talep bulunamadı' });
  }
  next();
}

// Mesajlar
app.get('/api/tickets/:id/messages', auth, talepErisimi, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT m.id, m.body, u.name FROM messages m
     JOIN users u ON u.id = m.user_id
     WHERE m.ticket_id = $1 ORDER BY m.id`,
    [req.params.id]
  );
  res.json(rows);
});

app.post('/api/tickets/:id/messages', auth, talepErisimi, async (req, res) => {
  const { body } = req.body || {};
  if (!metin(body)) return res.status(400).json({ error: 'Mesaj boş olamaz' });
  await pool.query(
    'INSERT INTO messages (ticket_id, user_id, body) VALUES ($1, $2, $3)',
    [req.params.id, req.user.id, body.trim()]
  );
  io.to(`talep-${Number(req.params.id)}`).emit('yeni-mesaj');
  res.status(201).json({ ok: true });
});

// Anlık bağlantı: önce giriş, sonra talebe erişim kontrolü
io.use((socket, next) => {
  try {
    socket.user = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET);
    next();
  } catch {
    next(new Error('Giriş gerekli'));
  }
});

io.on('connection', (socket) => {
  socket.on('katil', async (ticketId) => {
    const id = Number(ticketId);
    if (!Number.isInteger(id)) return;
    const { rows } = await pool.query('SELECT created_by FROM tickets WHERE id = $1', [id]);
    if (!rows[0] || (socket.user.role === 'customer' && rows[0].created_by !== socket.user.id)) return;
    socket.join(`talep-${id}`);
  });
});

server.listen(process.env.PORT || 3000, () => console.log('Sunucu çalışıyor'));