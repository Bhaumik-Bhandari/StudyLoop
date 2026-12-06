import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, Copy, Flame, LogIn, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { createFriendGroup, getMyFriendGroups, joinFriendGroup, leaveFriendGroup } from "../lib/friendsApi.js";

function groupErrorText(error) {
  if (error.status === 401 || error.status === 403) return "Sign in with a verified account to create or join friend streaks.";
  if (error.code === "LOCAL_FRIENDS_ONLY") return "Friend streaks currently run only on your local development server.";
  if (error.code === "DATABASE_UNAVAILABLE") return "Start the local account database, then refresh this page.";
  return error.message;
}

export default function FriendsPage() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState("");
  const [groupForm, setGroupForm] = useState({ name: "", dailyGoalMinutes: 20, streakMode: "everyone" });
  const [inviteCode, setInviteCode] = useState("");
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getMyFriendGroups();
      setGroups(result.groups ?? []);
    } catch (requestError) {
      setError(groupErrorText(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const perform = async (action, successMessage) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      if (successMessage) setNotice(successMessage);
      await refresh();
    } catch (requestError) {
      setError(groupErrorText(requestError));
    } finally {
      setBusy(false);
    }
  };

  const submitCreate = (event) => {
    event.preventDefault();
    void perform(async () => {
      const result = await createFriendGroup({ ...groupForm, dailyGoalMinutes: Number(groupForm.dailyGoalMinutes), timezone });
      if (result.group) setGroups((current) => [result.group, ...current]);
      setGroupForm({ name: "", dailyGoalMinutes: 20, streakMode: "everyone" });
    }, "Your group is ready. Share its invite code with up to four friends.");
  };

  const submitJoin = (event) => {
    event.preventDefault();
    void perform(async () => {
      await joinFriendGroup(inviteCode.trim().toUpperCase());
      setInviteCode("");
    }, "You joined the friend group.");
  };

  const copyCode = async (group) => {
    try {
      await navigator.clipboard.writeText(group.joinCode);
      setCopied(group.id);
      window.setTimeout(() => setCopied(""), 1800);
    } catch {
      setError("Clipboard access is unavailable. Select and copy the invite code manually.");
    }
  };

  const leaveGroup = (group) => {
    if (!window.confirm(`Leave “${group.name}”? Your personal focus history will stay in your account.`)) return;
    void perform(() => leaveFriendGroup(group.id), `You left ${group.name}.`);
  };

  return (
    <main className="content-page friends-page">
      <header className="content-intro friends-intro">
        <p className="eyebrow">STUDY TOGETHER</p>
        <h1>Small goals. Shared momentum.</h1>
        <p>Create an invite-only group of 2–5 friends. Only completed account-timed focus sessions count; members see your display name, focus minutes, and streak, never your subjects, marks, attendance, or email.</p>
      </header>

      <section className="friends-forms" aria-label="Create or join a friend group">
        <form className="editor-panel friends-form" onSubmit={submitCreate}>
          <div className="panel-heading"><div><p className="eyebrow ink-eyebrow">START A GROUP</p><h2>Create an invite-only streak</h2></div><UsersRound size={20} /></div>
          <label className="form-field"><span>Group name</span><input required maxLength={40} value={groupForm.name} onChange={(event) => setGroupForm({ ...groupForm, name: event.target.value })} placeholder="e.g. Library crew" /></label>
          <div className="friends-form-row">
            <label className="form-field"><span>Daily goal</span><select value={groupForm.dailyGoalMinutes} onChange={(event) => setGroupForm({ ...groupForm, dailyGoalMinutes: event.target.value })}>{[20, 30, 45, 60, 90, 120].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}</select></label>
            <label className="form-field"><span>Group streak counts when</span><select value={groupForm.streakMode} onChange={(event) => setGroupForm({ ...groupForm, streakMode: event.target.value })}><option value="everyone">Everyone meets the goal</option><option value="four-fifths">At least 80% meet the goal</option></select></label>
          </div>
          <button className="primary-action" disabled={busy} type="submit">Create group <ArrowRight size={15} /></button>
        </form>

        <form className="editor-panel friends-form friends-join-form" onSubmit={submitJoin}>
          <div className="panel-heading"><div><p className="eyebrow ink-eyebrow">HAVE AN INVITE?</p><h2>Join a friend group</h2></div><LogIn size={19} /></div>
          <p>Ask a group member for their 10-character invite code.</p>
          <label className="form-field"><span>Invite code</span><input required minLength={10} maxLength={10} autoCapitalize="characters" value={inviteCode} onChange={(event) => setInviteCode(event.target.value.toUpperCase())} placeholder="AB12CDE345" /></label>
          <button className="secondary-action" disabled={busy || inviteCode.trim().length !== 10} type="submit">Join group</button>
        </form>
      </section>

      {notice && <p className="account-message" role="status">{notice}</p>}
      {error && <div className="friends-error" role="status"><p>{error}</p>{(error.startsWith("Sign in") || error.includes("verified account") || error.includes("display name")) && <Link className="secondary-action" to="/account">Open account <ArrowRight size={14} /></Link>}</div>}

      <section className="friends-groups" aria-labelledby="friends-groups-title">
        <div className="friends-section-heading"><div><p className="eyebrow">YOUR CIRCLE</p><h2 id="friends-groups-title">Friend streaks</h2></div><button className="quiet-action" type="button" disabled={busy} onClick={() => void refresh()}>Refresh</button></div>
        {loading ? <div className="empty-records"><p>Loading your groups…</p></div> : groups.length === 0 ? <div className="friends-empty"><span><Flame size={22} /></span><h3>No group yet</h3><p>Create a group or join a friend with an invite code. Your own study streak is still available in the profile menu.</p></div> : <div className="friends-group-grid">{groups.map((group) => (
          <article className="friends-group-card" key={group.id}>
            <div className="friends-group-top"><div><p className="eyebrow">{group.memberCount}/5 FRIENDS · {group.dailyGoalMinutes} MIN DAILY</p><h3>{group.name}</h3></div><div className="friends-group-streak"><Flame size={18} /><strong>{group.currentStreak}</strong><span>day streak</span></div></div>
            <div className="friends-invite"><span>Invite code</span><code>{group.joinCode}</code><button type="button" aria-label={`Copy invite code for ${group.name}`} onClick={() => void copyCode(group)}>{copied === group.id ? <Check size={15} /> : <Copy size={15} />}{copied === group.id && <small>Copied</small>}</button></div>
            <ul className="friends-member-list">{group.members.map((member, index) => <li key={`${member.displayName}-${index}`}><span className="friends-member-avatar" aria-hidden="true">{member.displayName.slice(0, 1).toUpperCase()}</span><div className="friends-member-info"><strong>{member.displayName}{member.isRequester ? <small> · you</small> : ""}</strong><span>{member.focusingNow ? "Focusing now" : member.todayGoalMet ? "Daily goal met" : `${member.todayMinutes} of ${member.goalMinutes} min today`}</span></div><span className="friends-member-streak"><Flame size={14} />{member.personalStreak}</span></li>)}</ul>
            <div className="friends-group-bottom"><span>{group.streakMode === "everyone" ? "Everyone counts" : "80% group goal"} · private to members</span><button className="quiet-action" type="button" disabled={busy} onClick={() => leaveGroup(group)}>Leave</button></div>
          </article>
        ))}</div>}
      </section>

      <aside className="friends-note"><strong>How the streak is counted</strong><p>Only completed sessions recorded by a signed-in StudyLoop timer count. Daily focus time is capped at four hours per person. Browser-only sessions, manual entries, and extension-only sessions do not count. Your members list and streak update when you refresh this page; live updates and notifications are not enabled yet.</p></aside>
    </main>
  );
}
