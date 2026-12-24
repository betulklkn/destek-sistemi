import { useState } from 'react';
import Messages from './Messages.jsx';
const API = 'http://localhost:3000/api';
const DURUMLAR = { open: 'Açık', in_progress: 'İşlemde', resolved: 'Çözüldü' };

export default function App() {
  const [token, setToken] = useState('');
  const [role, setRole] = useState('');
  const [tickets, setTickets] = useState([]);
  const [error, setError] = useState('');

  async function request(path, body, t = token, method = body ? 'POST' : 'GET') {
    const res = await fetch(API + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      body: body && JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  }

  async function run(action) {
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.message);
    }
  }

  function submit(e, action) {
    e.preventDefault();
    const form = e.target;
    run(async () => {
      await action(Object.fromEntries(new FormData(form)));
      form.reset();
    });
  }

  const login = async (values) => {
    const { token: t } = await request('/login', values);
    setTickets(await request('/tickets', null, t));
    setRole(JSON.parse(atob(t.split('.')[1])).role);
    setToken(t);
  };

  const addTicket = async (values) => {
    await request('/tickets', values);
    setTickets(await request('/tickets'));
  };

  const changeStatus = (id, status) =>
    run(async () => {
      await request(`/tickets/${id}`, { status }, token, 'PATCH');
      setTickets(await request('/tickets'));
    });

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
          {role === 'customer' && (
            <form onSubmit={(e) => submit(e, addTicket)}>
              <input name="title" placeholder="Başlık" required />
              <input name="description" placeholder="Açıklama" required />
              <button>Talep aç</button>
            </form>
          )}
          <ul>
            {tickets.map((t) => (
              <li key={t.id}>
                <b>{t.title}</b>: {t.description}{' '}
                {role === 'customer' ? (
                  <em>({DURUMLAR[t.status]})</em>
                ) : (
                  <select value={t.status} onChange={(e) => changeStatus(t.id, e.target.value)}>
                    {Object.entries(DURUMLAR).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                )}
                <small> [{t.category || 'Diğer'}{t.priority === 'high' && ' · Yüksek öncelik'}] </small>
                <Messages ticketId={t.id} token={token} />

              </li>
            ))}
          </ul>
          <button onClick={() => setToken('')}>Çıkış</button>
        </>
      )}
    </main>
  );
}