import { useState, useEffect } from 'react';
import { io } from 'socket.io-client';

export default function Messages({ ticketId, token }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const url = `http://localhost:3000/api/tickets/${ticketId}/messages`;
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

  async function call(options) {
    setError('');
    try {
      const res = await fetch(url, { headers, ...options });
      if (!res.ok) throw new Error(`Sunucu hatası: ${res.status}`);
      return await res.json();
    } catch (err) {
      setError(err.message);
    }
  }

  const load = async () => {
    const data = await call();
    if (data) setList(data);
  };

  const send = async (e) => {
    e.preventDefault();
    const form = e.target;
    const ok = await call({ method: 'POST', body: JSON.stringify({ body: form.body.value }) });
    if (ok) {
      form.reset();
      load();
    }
  };
    const acik = list !== null;

  useEffect(() => {
    if (!acik) return;
    const socket = io('http://localhost:3000', { auth: { token } });
    socket.on('connect', () => socket.emit('katil', ticketId));
    socket.on('yeni-mesaj', load);
    return () => socket.disconnect();
  }, [acik, ticketId, token]);

  return (
    <div>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      {!list ? (
        <button onClick={load}>Mesajlar</button>
      ) : (
        <>
          {list.map((m) => (
            <p key={m.id}><b>{m.name}:</b> {m.body}</p>
          ))}
          <form onSubmit={send}>
            <input name="body" placeholder="Mesaj yaz" required />
            <button>Gönder</button>
          </form>
        </>
      )}
    </div>
  );
}