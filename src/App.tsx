import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import TopNav from './components/TopNav';
import Login from './pages/Login';
import Home from './pages/Home';
import Connections from './pages/Connections';
import SendMessage from './pages/SendMessage';
import AddCampaign from './pages/AddCampaign';
import Templates from './pages/Templates';
import AddTemplate from './pages/AddTemplate';
import Tags from './pages/Tags';
import Blocklist from './pages/Blocklist';
import Users from './pages/Users';
import AddUser from './pages/AddUser';
import Inbox from './pages/Inbox';
import Status from './pages/Status';
import OptOut from './pages/OptOut';
import WhatsNew from './components/WhatsNew';
import { useAuth } from './auth';
import menu from './menu.json';
import { useConnections } from './storage';
import { api } from './api/client';
import type { Connection } from './api/types';
import { useEffect } from 'react';

export default function App() {
  const { session, loading } = useAuth();
  const { mergeById } = useConnections();
  const { pathname } = useLocation();

  // On login, pull the user's connections from the backend into the shared
  // store so they appear in the Connections tab and the dropdowns.
  useEffect(() => {
    if (!session?.id) return;
    api
      .get<{ connections: Connection[] }>(`/v1/users/${session.id}/connections`)
      .then((r) => mergeById(r.connections))
      .catch(() => {});
  }, [session?.id, mergeById]);

  // Opt-out links from campaign messages are public: no login, no app chrome.
  if (pathname.startsWith('/u/')) {
    return (
      <Routes>
        <Route path="/u/:token" element={<OptOut />} />
      </Routes>
    );
  }

  // While restoring the session from a stored token, avoid flashing the login.
  if (loading) return <div className="auth-screen" />;
  if (!session) return <Login />;

  return (
    <div className="app">
      <TopNav />
      <main className="content">
        <Routes>
          <Route path="/" element={<Home />} />
          {menu.connections && <Route path="/connections" element={<Connections />} />}
          {menu.campaigns && (
            <>
              <Route path="/campaigns" element={<SendMessage />} />
              <Route path="/campaigns/add" element={<AddCampaign />} />
            </>
          )}
          <Route path="/send" element={<Navigate to="/campaigns" replace />} />
          {menu.tags && <Route path="/tags" element={<Tags />} />}
          {menu.blocklist && <Route path="/blocklist" element={<Blocklist />} />}
          {menu.templates && (
            <>
              <Route path="/templates" element={<Templates />} />
              <Route path="/templates/add" element={<AddTemplate />} />
            </>
          )}
          {/* Pages switched off in menu.json, and admin-only pages for non-admins, fall through to the "*" redirect. */}
          {menu.users && session.role === 'admin' && (
            <>
              <Route path="/users" element={<Users />} />
              <Route path="/users/add" element={<AddUser />} />
            </>
          )}
          {menu.inbox && <Route path="/inbox" element={<Inbox />} />}
          {menu.status && <Route path="/status" element={<Status />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <footer className="floating-footer">
        SendGo · powered by <strong>AETURNS</strong> 2026
      </footer>

      <WhatsNew />
    </div>
  );
}
