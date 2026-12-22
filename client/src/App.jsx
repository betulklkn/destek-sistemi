import { useState } from 'react';

const API = 'http://localhost:3000/api';

export default function App() {
  const [token, setToken] = useState('');
  const [tickets, setTickets] = useState([]);
  const [error, setError] = useState('');

  async function request(path, body, t = token) {
    const res = await fetch(API + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      body: body && JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  }

  async function submit(e, action) {
    e.preventDefault();
    const form = e.target;
    setError('');
    try {
      await action(Object.fromEntries(new FormData(form)));
      form.reset();
    } catch (err) {
      setError(err.message);
    }
  }

  const login = async (values) => {
    const { token: t } = await request('/login', values);
    setTickets(await request('/tickets', null, t));
    setToken(t);
  };

  const addTicket = async (values) => {
    await request('/tickets', values);
    setTickets(await request('/tickets'));
  };

  return (
    <main>
      <h1>Destek Sistemi</h1>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}

      {!token ? (
        <form onSubmit={(e) => submit(e, login)}>
          <input name="email" type="email" placeholder="E-posta" required />
          <input name="password" type="password" placeholder="Şifre" required />
          <button>Giriş yap</button>
        </form>
      ) : (
        <>
          <form onSubmit={(e) => submit(e, addTicket)}>
            <input name="title" placeholder="Başlık" required />
            <input name="description" placeholder="Açıklama" required />
            <button>Talep aç</button>
          </form>
          <ul>
            {tickets.map((t) => (
              <li key={t.id}>
                <b>{t.title}</b>: {t.description} ({t.status})
              </li>
            ))}
          </ul>
          <button onClick={() => setToken('')}>Çıkış</button>
        </>
      )}
    </main>
  );
}