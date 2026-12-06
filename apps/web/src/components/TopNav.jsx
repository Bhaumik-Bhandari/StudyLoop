import { BookOpen, Bot, ChartNoAxesColumn, ClipboardCheck, ClipboardList, Flame, GraduationCap, House, Settings2, Sparkles, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { NavLink, useLocation } from "react-router-dom";
import { getAccount } from "../lib/accountApi.js";
import { getStreakSummary } from "../lib/streaks.js";

const links = [
  { to: "/", label: "Home", Icon: House },
  { to: "/sessions", label: "Sessions", Icon: ClipboardList },
  { to: "/subjects", label: "Subjects", Icon: BookOpen },
  { to: "/marks", label: "Marks", Icon: GraduationCap },
  { to: "/insights", label: "Insights", Icon: ChartNoAxesColumn },
  { to: "/plan", label: "Plan", Icon: Sparkles },
  { to: "/coach", label: "Coach", Icon: Bot },
  { to: "/attendance", label: "Attendance", Icon: ClipboardCheck },
  { to: "/settings", label: "Settings", Icon: Settings2 },
];

export default function TopNav({ minimal = false }) {
  const app = useSelector((state) => state.app);
  const location = useLocation();
  const menuRef = useRef(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [account, setAccount] = useState(null);
  const [accountChecked, setAccountChecked] = useState(false);
  const streak = getStreakSummary(app.sessions);
  const schoolProfile = app.profile.institutionType === "school";
  const profileSummary = schoolProfile
    ? [app.profile.school, app.profile.grade ? `Grade ${app.profile.grade}` : "", app.profile.board].filter(Boolean).join(" · ")
    : [app.profile.college, app.profile.branch, app.profile.semester ? `Semester ${app.profile.semester}` : ""].filter(Boolean).join(" · ");

  useEffect(() => {
    if (minimal) return undefined;
    let mounted = true;
    const refreshAccount = () => { void getAccount().then((result) => {
      if (mounted) setAccount(result.user);
    }).catch(() => {
      if (mounted) setAccount(null);
    }).finally(() => {
      if (mounted) setAccountChecked(true);
    }); };
    refreshAccount();
    window.addEventListener("studyloop:account-updated", refreshAccount);
    return () => { mounted = false; window.removeEventListener("studyloop:account-updated", refreshAccount); };
  }, [minimal]);

  useEffect(() => setProfileOpen(false), [location.pathname]);

  useEffect(() => {
    if (!profileOpen) return undefined;
    const closeOutside = (event) => {
      if (!menuRef.current?.contains(event.target)) setProfileOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setProfileOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileOpen]);

  return (
    <header className="topbar">
      <NavLink className="brand" to="/" aria-label="StudyLoop home">
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
        <span>StudyLoop</span>
      </NavLink>
      {!minimal && <nav className="nav-links" aria-label="Main navigation">
        {links.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end={to === "/"} aria-label={label} title={label} className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}>
            <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>}
      {!minimal && <div className="profile-menu-wrap" ref={menuRef}>
        <button className="avatar" type="button" aria-label="Open profile menu" aria-expanded={profileOpen} aria-controls="profile-menu-panel" onClick={() => setProfileOpen((open) => !open)}>{(account?.displayName?.slice(0, 1) || account?.email?.slice(0, 1))?.toUpperCase() ?? <UserRound size={17} />}</button>
        {profileOpen && <section className="profile-menu-panel" id="profile-menu-panel" aria-label="Profile and account menu">
          <div className="profile-menu-heading"><div className="profile-menu-avatar" aria-hidden="true">{(account?.displayName?.slice(0, 1) || account?.email?.slice(0, 1))?.toUpperCase() ?? <UserRound size={18} />}</div><div><span>{account ? "Signed in" : accountChecked ? "Browser profile" : "Checking account…"}</span><strong>{account?.displayName || account?.email || "Your StudyLoop profile"}</strong>{account?.displayName && <small>{account.email}</small>}</div></div>
          {account && <small className={`profile-menu-verification${account.emailVerified ? " is-verified" : ""}`}>{account.emailVerified ? "Email verified" : "Email needs verification"}</small>}
          <p className="profile-menu-school">{profileSummary || (schoolProfile ? "Add your school and grade" : "Add your college, branch, and semester")}</p>
          {app.profile.fullName && <p className="profile-menu-real-name"><strong>Private real name</strong> · {app.profile.fullName} <span>Only used to match your imported records.</span></p>}
          <div className="profile-menu-streak"><span className="profile-streak-icon"><Flame size={18} /></span><div><strong>{streak.current} {streak.current === 1 ? "day" : "days"}</strong><span>current study streak</span></div><small>Best {streak.longest}</small></div>
          <nav className="profile-menu-links" aria-label="Profile links">
            <NavLink to="/account">Account details</NavLink>
            <NavLink to="/import">Import records</NavLink>
            <NavLink to="/friends">Friend streaks</NavLink>
            <NavLink to="/onboarding">Study profile & consent</NavLink>
            <NavLink to="/settings">Settings</NavLink>
          </nav>
        </section>}
      </div>}
    </header>
  );
}
