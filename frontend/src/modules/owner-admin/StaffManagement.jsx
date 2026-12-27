import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../../services/api/client.js';

const ROLES = ['MANAGER', 'KITCHEN', 'WAITER', 'CASHIER'];

function RoleSelect({ value, onChange, name, disabled = false }) {
  const [open, setOpen] = useState(false);

  return (
    <div className={`role-picker${open ? ' is-open' : ''}`}>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        type="button"
        className="role-picker-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(current => !current)}
      >
        <span>{value}</span>
        <span className="role-picker-chevron" aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div className="role-picker-menu" role="listbox" aria-label="Select staff role">
          {ROLES.map((role, index) => (
            <button
              type="button"
              role="option"
              aria-selected={value === role}
              className={`role-picker-option${value === role ? ' is-selected' : ''}`}
              key={role}
              style={{ '--option-index': index }}
              onClick={() => {
                onChange(role);
                setOpen(false);
              }}
            >
              <span className="role-option-dot" />
              <span>{role}</span>
              {value === role && <span className="role-option-check">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function StaffManagement() {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [resetUserId, setResetUserId] = useState(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [createRole, setCreateRole] = useState('KITCHEN');

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api('/owner/staff');
      setStaff(Array.isArray(result) ? result : []);
      setError('');
    } catch (e) {
      setError(e.message || 'Could not load staff accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadStaff(); }, [loadStaff]);

  async function createStaff(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/owner/staff', {
        email: String(data.get('email') || '').trim(),
        password: String(data.get('password') || ''),
        role: String(data.get('role') || 'KITCHEN')
      });
      form.reset();
      setCreateRole('KITCHEN');
      setMessage('Staff account created successfully.');
      await loadStaff();
    } catch (e) {
      setError(e.message || 'Could not create staff account.');
    } finally {
      setBusy(false);
    }
  }

  async function updateRole(user, role) {
    if (user.role === role) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await api(`/owner/staff/${user.id}/role`, { role }, 'PUT');
      setMessage('Staff role updated.');
      await loadStaff();
    } catch (e) {
      setError(e.message || 'Could not update staff role.');
    } finally { setBusy(false); }
  }

  async function submitPasswordReset(user) {
    if (resetPasswordValue.length < 8 || resetPasswordValue.length > 72) {
      setError('Temporary password must be between 8 and 72 characters.');
      return;
    }
    if (!window.confirm(`Reset password for ${user.email}? Their existing sessions will be revoked.`)) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await api(`/owner/staff/${user.id}/password`, { newPassword: resetPasswordValue }, 'PUT');
      setMessage('Staff password reset. Share the new temporary password securely.');
      setResetUserId(null);
      setResetPasswordValue('');
    } catch (e) {
      setError(e.message || 'Could not reset staff password.');
    } finally { setBusy(false); }
  }

  function cancelPasswordReset() {
    setResetUserId(null);
    setResetPasswordValue('');
  }

  async function toggleActive(user) {
    const next = !user.active;
    if (!window.confirm(next
      ? `Activate ${user.email}?`
      : `Deactivate ${user.email}? Their current login session will stop working.`)) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await api(`/owner/staff/${user.id}/active`, { active: next }, 'PUT');
      setMessage(next ? 'Staff account activated.' : 'Staff account deactivated.');
      await loadStaff();
    } catch (e) {
      setError(e.message || 'Could not update staff account.');
    } finally { setBusy(false); }
  }

  const token = sessionStorage.getItem('token');
  if (!token) return <Navigate to="/login" replace />;

  return (
    <main className="owner-dashboard">
      <header className="owner-header">
        <div>
          <h1>Staff Management</h1>
          <p>Create accounts and manage restaurant staff access.</p>
        </div>
        <Link to="/owner" className="owner-kitchen-link">Back to Dashboard</Link>
      </header>

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      <section className="owner-section">
        <h2>Add Staff Member</h2>
        <form className="wifi-settings-form" onSubmit={createStaff}>
          <label>Email address
            <input name="email" type="email" maxLength="160" autoComplete="off" required />
          </label>
          <label>Temporary password
            <input name="password" type="password" minLength="8" maxLength="72" autoComplete="new-password" required />
          </label>
          <label>Role
            <RoleSelect name="role" value={createRole} onChange={setCreateRole} />
          </label>
          <button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Create Staff Account'}</button>
        </form>
        <p className="wifi-settings-note">Share the login details securely with the staff member. They should change the temporary password before regular use.</p>
      </section>

      <section className="owner-section">
        <div className="section-heading">
          <div><h2>Restaurant Staff</h2><p>{staff.length} staff account(s)</p></div>
          <button type="button" onClick={loadStaff} disabled={loading || busy}>Refresh</button>
        </div>
        {loading ? <p>Loading staff…</p> : staff.length === 0 ? (
          <p>No staff accounts have been created yet.</p>
        ) : (
          <div className="staff-list">
            {staff.map(user => (
              <article className="staff-list-item" key={user.id}>
                <div>
                  <strong>{user.email}</strong>
                  <p>{user.active ? 'Active' : 'Disabled'} · {user.role}</p>
                </div>
                <label>
                  Role
                  <RoleSelect value={user.role} disabled={busy || !user.active}
                    onChange={role => updateRole(user, role)} />
                </label>
                <div className="staff-actions">
                  {resetUserId === user.id ? (
                    <>
                      <label className="staff-reset-password">New temporary password
                        <input type="password" minLength="8" maxLength="72" autoComplete="new-password"
                          value={resetPasswordValue} onChange={event => setResetPasswordValue(event.target.value)} />
                      </label>
                      <button type="button" disabled={busy} onClick={() => submitPasswordReset(user)}>Save Password</button>
                      <button type="button" disabled={busy} onClick={cancelPasswordReset}>Cancel</button>
                    </>
                  ) : (
                    <button type="button" disabled={busy || !user.active}
                      onClick={() => { setResetUserId(user.id); setResetPasswordValue(''); }}>Reset Password</button>
                  )}
                  <button type="button" disabled={busy} onClick={() => toggleActive(user)}>
                    {user.active ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
