require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const app = express();
app.use(cors());
app.use(express.json());

const metin = (v) => typeof v === 'string' && v.trim().length > 0;

// Kayıt
app.post('/api/register', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!metin(name) || !metin(email) || !metin(password) || password.length < 8) {
    return res.status(400).json({ error: 'Ad, e-posta ve en az 8 karakterli şifre gerekli' });
  }
  const hash = await bcrypt.hash(password, 10); // şifre asla düz saklanmaz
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

app.listen(process.env.PORT || 3000, () => console.log('Sunucu çalışıyor'));
